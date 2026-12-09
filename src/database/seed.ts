import 'dotenv/config';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sql, type Kysely } from 'kysely';
import { createCourseDB, up as migrateCourseDB, type CourseDatabase } from './courseDB.ts';
import { createForumDB, up as migrateForumDB } from './forumDB.ts';
import { createMapTackDB, up as migrateMapTackDB, type MapTackDatabase } from './mapTackDB.ts';
import {
  mockDepartments,
  mockCourses,
  mockMajors,
  mockMinors,
  mockMajorRequirements,
  mockMinorRequirements,
  mockPrerequisites,
} from '../data/mockCourseData.js';
import {
  mockHousing,
  mockFoodHubs,
  mockStandaloneFood,
} from '../data/mappingData.ts';

/**
 * Generates a deterministic RFC-4122-shaped UUID from a namespace and key
 * so seeded records keep stable UUIDs across repeated runs.
 */
export function deterministicUuid(namespace: string, key: string): string {
  const bytes = createHash('sha256').update(`${namespace}:${key}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function parseMonthlyRent(estimatedRent?: string): number | null {
  if (!estimatedRent) return null;
  const match = estimatedRent.replace(/,/g, '').match(/\$(\d+)/);
  return match ? Number(match[1]) : null;
}

/**
 * Idempotently seeds course_db with departments, courses, majors, minors,
 * degree requirements, and prerequisites.
 */
export interface CourseSeedResult {
  /** mock course id -> the course_id (uuid) actually present in the DB. */
  courseIdByMockId: Map<string, string>;
}

export async function seedCourseCatalog(db: Kysely<CourseDatabase>): Promise<CourseSeedResult> {
  return await db.transaction().execute(async (trx) => {
    for (const dept of mockDepartments) {
      await trx
        .insertInto('departments')
        .values({
          alpha_code: dept.alpha_code,
          department_name: dept.department_name,
        })
        .onConflict((oc) =>
          oc.column('alpha_code').doUpdateSet({ department_name: dept.department_name })
        )
        .execute();
    }

    const courseIdByMockId = new Map<string, string>();
    for (const c of mockCourses) {
      const targetId = deterministicUuid('course', c.course_id);
      const row = await trx
        .insertInto('courses')
        .values({
          course_id: targetId,
          alpha_code: c.alpha_code,
          numeric_code: c.numeric_code,
          title: c.title,
          description: c.description,
          credit_hours: c.credit_hours,
        })
        .onConflict((oc) =>
          oc.columns(['alpha_code', 'numeric_code']).doUpdateSet({
            title: c.title,
            description: c.description,
            credit_hours: c.credit_hours,
          })
        )
        .returning(['course_id'])
        .executeTakeFirstOrThrow();
      courseIdByMockId.set(c.course_id, row.course_id);
    }

    const majorIdByMockId = new Map<string, string>();
    for (const m of mockMajors) {
      const existing = await trx
        .selectFrom('majors')
        .select('major_id')
        .where('alpha_code', '=', m.alpha_code)
        .where('title', '=', m.title)
        .where('type', '=', m.type)
        .executeTakeFirst();

      if (existing) {
        await trx
          .updateTable('majors')
          .set({ description: m.description })
          .where('major_id', '=', existing.major_id)
          .execute();
        majorIdByMockId.set(m.major_id, existing.major_id);
      } else {
        const majorId = deterministicUuid('major', m.major_id);
        await trx
          .insertInto('majors')
          .values({
            major_id: majorId,
            alpha_code: m.alpha_code,
            title: m.title,
            description: m.description,
            type: m.type,
          })
          .onConflict((oc) =>
            oc.column('major_id').doUpdateSet({
              alpha_code: m.alpha_code,
              title: m.title,
              description: m.description,
              type: m.type,
            })
          )
          .execute();
        majorIdByMockId.set(m.major_id, majorId);
      }
    }

    const minorIdByMockId = new Map<string, string>();
    for (const m of mockMinors) {
      const existing = await trx
        .selectFrom('minors')
        .select('minor_id')
        .where('alpha_code', '=', m.alpha_code)
        .where('title', '=', m.title)
        .executeTakeFirst();

      if (existing) {
        await trx
          .updateTable('minors')
          .set({ description: m.description })
          .where('minor_id', '=', existing.minor_id)
          .execute();
        minorIdByMockId.set(m.minor_id, existing.minor_id);
      } else {
        const minorId = deterministicUuid('minor', m.minor_id);
        await trx
          .insertInto('minors')
          .values({
            minor_id: minorId,
            alpha_code: m.alpha_code,
            title: m.title,
            description: m.description,
          })
          .onConflict((oc) =>
            oc.column('minor_id').doUpdateSet({
              alpha_code: m.alpha_code,
              title: m.title,
              description: m.description,
            })
          )
          .execute();
        minorIdByMockId.set(m.minor_id, minorId);
      }
    }

    // Clear stale links for the majors/minors/courses we are (re)seeding so a
    // re-seed doesn't leave behind requirement and prerequisite rows that were
    // removed from the mock data (design flaw DES-...: the seed only upserts).
    const seededCourseIds = [...courseIdByMockId.values()];
    if (seededCourseIds.length > 0) {
      await trx.deleteFrom('prerequisites')
        .where('course_id', 'in', seededCourseIds).execute();
      // Retired courses (present in the DB from an earlier seed but absent from
      // the current mock data) keep their old uuid and linger as orphans. Delete
      // them; their prerequisites/requirements cascade away.
      await trx.deleteFrom('courses')
        .where('course_id', 'not in', seededCourseIds).execute();
    }
    const seededMajorIds = [...majorIdByMockId.values()];
    if (seededMajorIds.length > 0) {
      await trx.deleteFrom('major_requirements')
        .where('major_id', 'in', seededMajorIds).execute();
      // Remove retired majors (and cascade their major_requirements) left over
      // from an earlier seed so re-seeding reflects the current catalog cleanly.
      await trx.deleteFrom('majors')
        .where('major_id', 'not in', seededMajorIds).execute();
    }
    const seededMinorIds = [...minorIdByMockId.values()];
    if (seededMinorIds.length > 0) {
      await trx.deleteFrom('minor_requirements')
        .where('minor_id', 'in', seededMinorIds).execute();
      // Remove retired minors (and cascade their minor_requirements) left over
      // from an earlier seed.
      await trx.deleteFrom('minors')
        .where('minor_id', 'not in', seededMinorIds).execute();
    }

    for (const req of mockMajorRequirements) {
      const majorId = majorIdByMockId.get(req.major_id);
      const courseId = courseIdByMockId.get(req.course_id);
      if (!majorId || !courseId) continue;
      await trx
        .insertInto('major_requirements')
        .values({ major_id: majorId, course_id: courseId })
        .onConflict((oc) => oc.columns(['major_id', 'course_id']).doNothing())
        .execute();
    }

    for (const req of mockMinorRequirements) {
      const minorId = minorIdByMockId.get(req.minor_id);
      const courseId = courseIdByMockId.get(req.course_id);
      if (!minorId || !courseId) continue;
      await trx
        .insertInto('minor_requirements')
        .values({ minor_id: minorId, course_id: courseId })
        .onConflict((oc) => oc.columns(['minor_id', 'course_id']).doNothing())
        .execute();
    }

    for (const prereq of mockPrerequisites) {
      const courseId = courseIdByMockId.get(prereq.course_id);
      const requiredCourseId = courseIdByMockId.get(prereq.required_course_id);
      if (!courseId || !requiredCourseId) continue;
      await trx
        .insertInto('prerequisites')
        .values({ course_id: courseId, required_course_id: requiredCourseId })
        .onConflict((oc) => oc.columns(['course_id', 'required_course_id']).doNothing())
        .execute();
    }

    return { courseIdByMockId };
  });
}

/**
 * Idempotently seeds map_tack_db with UNC Charlotte, housing, food places, and map tacks.
 */
export async function seedMapTacks(db: Kysely<MapTackDatabase>): Promise<void> {
  await db.transaction().execute(async (trx) => {
    let university = await trx
      .selectFrom('universities')
      .select('university_id')
      .where('email_domain', '=', 'charlotte.edu')
      .executeTakeFirst();

    if (!university) {
      university = await trx
        .insertInto('universities')
        .values({
          name: 'UNC Charlotte',
          email_domain: 'charlotte.edu',
          city: 'Charlotte',
          state: 'NC',
        })
        .returning('university_id')
        .executeTakeFirstOrThrow();
    }

    const universityId = university.university_id;

    for (const h of mockHousing) {
      const existing = await trx
        .selectFrom('housing')
        .select('housing_id')
        .where('external_id', '=', h.id)
        .executeTakeFirst();

      const values = {
        university_id: universityId,
        external_id: h.id,
        name: h.name,
        address: h.address,
        monthly_rent: parseMonthlyRent(h.estimatedRent),
        tier: h.tier,
        walkable: h.walkable,
        summary: h.summary,
        property_type: h.propertyType,
        floor_plans: h.floorPlans,
        estimated_rent: h.estimatedRent,
        commute_info: h.commuteInfo,
        lease_type: h.leaseType,
        amenities: sql<string[] | null>`${JSON.stringify(h.amenities)}::jsonb`,
      };

      let housingId: number;
      if (existing) {
        await trx
          .updateTable('housing')
          .set(values)
          .where('housing_id', '=', existing.housing_id)
          .execute();
        housingId = existing.housing_id;
      } else {
        const inserted = await trx
          .insertInto('housing')
          .values(values)
          .returning('housing_id')
          .executeTakeFirstOrThrow();
        housingId = inserted.housing_id;
      }

      const existingTack = await trx
        .selectFrom('map_tacks')
        .select('tack_id')
        .where('housing_id', '=', housingId)
        .executeTakeFirst();

      if (existingTack) {
        await trx
          .updateTable('map_tacks')
          .set({
            latitude: h.lat,
            longitude: h.lng,
            distance_miles: h.distanceMiles,
          })
          .where('tack_id', '=', existingTack.tack_id)
          .execute();
      } else {
        await trx
          .insertInto('map_tacks')
          .values({
            housing_id: housingId,
            food_place_id: null,
            latitude: h.lat,
            longitude: h.lng,
            distance_miles: h.distanceMiles,
          })
          .execute();
      }
    }

    const foodRows = [
      ...mockFoodHubs.map((hub) => ({
        external_id: hub.id,
        name: hub.name,
        category: 'hub' as const,
        type: 'Food Hub',
        address: hub.address,
        price: null,
        description: hub.description,
        tenants: hub.tenants,
        lat: hub.lat,
        lng: hub.lng,
        distanceMiles: hub.distanceMiles,
      })),
      ...mockStandaloneFood.map((f) => ({
        external_id: f.id,
        name: f.name,
        category: 'food' as const,
        type: f.cuisine,
        address: f.address,
        price: f.price ?? null,
        description: null,
        tenants: null,
        lat: f.lat,
        lng: f.lng,
        distanceMiles: f.distanceMiles,
      })),
    ];

    for (const f of foodRows) {
      const existing = await trx
        .selectFrom('food_places')
        .select('food_place_id')
        .where('external_id', '=', f.external_id)
        .executeTakeFirst();

      const values = {
        university_id: universityId,
        external_id: f.external_id,
        name: f.name,
        category: f.category,
        type: f.type,
        address: f.address,
        price: f.price,
        description: f.description,
        tenants: f.tenants ? sql<Array<{ name: string; cuisine: string; price?: string }> | null>`${JSON.stringify(f.tenants)}::jsonb` : null,
      };

      let foodPlaceId: number;
      if (existing) {
        await trx
          .updateTable('food_places')
          .set(values)
          .where('food_place_id', '=', existing.food_place_id)
          .execute();
        foodPlaceId = existing.food_place_id;
      } else {
        const inserted = await trx
          .insertInto('food_places')
          .values(values)
          .returning('food_place_id')
          .executeTakeFirstOrThrow();
        foodPlaceId = inserted.food_place_id;
      }

      const existingTack = await trx
        .selectFrom('map_tacks')
        .select('tack_id')
        .where('food_place_id', '=', foodPlaceId)
        .executeTakeFirst();

      if (existingTack) {
        await trx
          .updateTable('map_tacks')
          .set({
            latitude: f.lat,
            longitude: f.lng,
            distance_miles: f.distanceMiles,
          })
          .where('tack_id', '=', existingTack.tack_id)
          .execute();
      } else {
        await trx
          .insertInto('map_tacks')
          .values({
            housing_id: null,
            food_place_id: foodPlaceId,
            latitude: f.lat,
            longitude: f.lng,
            distance_miles: f.distanceMiles,
          })
          .execute();
      }
    }
  });
}

async function runSeed(): Promise<void> {
  let failed = false;
  let courseSeed: CourseSeedResult | null = null;

  if (process.env.COURSE_DATABASE_URL) {
    const courseDb = createCourseDB(process.env.COURSE_DATABASE_URL);
    try {
      await migrateCourseDB(courseDb);
      courseSeed = await seedCourseCatalog(courseDb);
      console.log('[db:seed] Seeded course-db successfully.');
    } catch (err) {
      failed = true;
      console.error('[db:seed] Failed to seed course-db:', err);
    } finally {
      await courseDb.destroy().catch(() => {});
    }
  } else {
    console.log('[db:seed] Skipping course-db (COURSE_DATABASE_URL is not set).');
  }

  // Reviews may only move to UUIDs once the catalog serves those UUIDs
  if (process.env.FORUM_DATABASE_URL && courseSeed) {
    const forumDb = createForumDB(process.env.FORUM_DATABASE_URL);
    try {
      await migrateForumDB(forumDb);

      // Reviews were written against the mock course ids in use at the time.
      // Map every mock id the catalog has ever served to the uuid the courses
      // table actually holds for that course now. Legacy ids that were renamed
      // alias to the current mock id; ids whose course was retired map to null
      // and are left orphaned (with a warning).
      //
      // Note: we resolve to the uuid the seed *produced*, not a freshly computed
      // one. On a database seeded earlier, ON CONFLICT (alpha_code, numeric_code)
      // keeps the original row (e.g. ITIS 3310 still has uuid('c-108')), so a
      // recomputed uuid would point reviews at a course_id that does not exist.
      const legacyCourseIdAliases: Record<string, string | null> = {
        // On the pre-scrape catalog, c-107 was ITIS 2300 and c-113 was ITCS 3160;
        // both were retired, so their reviews are orphaned.
        'c-107': null,
        'c-113': null,
        // c-108 was ITIS 3310, which survives as c-itis-3310.
        'c-108': 'c-itis-3310',
      };

      // mock id -> uuid the DB actually holds for that course.
      const mockIdToExistingUuid = new Map<string, string>();
      for (const c of mockCourses) {
        const existing = courseSeed.courseIdByMockId.get(c.course_id);
        if (existing) mockIdToExistingUuid.set(c.course_id, existing);
      }

      let updatedCount = 0;
      for (const c of mockCourses) {
        const targetUuid = courseSeed.courseIdByMockId.get(c.course_id);
        if (!targetUuid) continue;
        const res = await forumDb
          .updateTable('reviews')
          .set({ target_id: targetUuid })
          .where('target_type', '=', 'course')
          .where('target_id', '=', c.course_id)
          .executeTakeFirst();
        updatedCount += Number(res.numUpdatedRows ?? 0);
      }

      // Follow the legacy aliases for reviews still pointing at an old id.
      for (const [oldId, newMockId] of Object.entries(legacyCourseIdAliases)) {
        if (newMockId === null) {
          console.warn(`[db:seed] Course '${oldId}' was retired; its reviews (if any) stay orphaned under target_id '${oldId}'.`);
          continue;
        }
        const targetUuid = mockIdToExistingUuid.get(newMockId);
        if (!targetUuid) {
          console.warn(`[db:seed] Course '${oldId}' aliases to '${newMockId}', which is not in the catalog; leaving its reviews orphaned.`);
          continue;
        }
        const res = await forumDb
          .updateTable('reviews')
          .set({ target_id: targetUuid })
          .where('target_type', '=', 'course')
          .where('target_id', '=', oldId)
          .executeTakeFirst();
        updatedCount += Number(res.numUpdatedRows ?? 0);
      }

      console.log(`[db:seed] Rewrote ${updatedCount} legacy course review target(s) in forum-db.`);
    } catch (err) {
      failed = true;
      console.error('[db:seed] Failed to rewrite legacy review targets in forum-db:', err);
    } finally {
      await forumDb.destroy().catch(() => {});
    }
  } else {
    console.log('[db:seed] Skipping forum-db review target rewrite (needs FORUM_DATABASE_URL and a successful course-db seed).');
  }

  if (process.env.MAP_TACK_DATABASE_URL) {
    const mapTackDb = createMapTackDB(process.env.MAP_TACK_DATABASE_URL);
    try {
      await migrateMapTackDB(mapTackDb);
      await seedMapTacks(mapTackDb);
      console.log('[db:seed] Seeded map-tack-db successfully.');
    } catch (err) {
      failed = true;
      console.error('[db:seed] Failed to seed map-tack-db:', err);
    } finally {
      await mapTackDb.destroy().catch(() => {});
    }
  } else {
    console.log('[db:seed] Skipping map-tack-db (MAP_TACK_DATABASE_URL is not set).');
  }

  if (failed) {
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  runSeed().catch((err) => {
    console.error('[db:seed] Unexpected error:', err);
    process.exit(1);
  });
}
