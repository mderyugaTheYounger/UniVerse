import { Router } from 'express';
import type { RequestHandler, Response } from 'express';
import type { Kysely } from 'kysely';
import { getCurrentUserId } from './lib/getCurrentUserId.ts';
import { errorFields, httpError } from './lib/errors.ts';
import type { Request } from 'express';
import {
  getDepartments,
  getCourses,
  getPrerequisitesForCourse,
  getMajors,
  getCoursesForMajor,
  getMajorsWithCourses,
  getMinors,
  getCoursesForMinor,
  getMinorsWithCourses,
  type CourseDatabase,
} from '../src/database/courseDB.ts';
import {
  getPlanEntriesByUserId,
  createPlanEntry,
  createPlanEntriesBulk,
  updatePlanEntry,
  deletePlanEntry,
  type CoursePlanDatabase,
} from '../src/database/coursePlanDB.ts';
import {
  mockDepartments,
  mockCourses,
  mockMajors,
  mockMinors,
  mockPrerequisites,
  getPrerequisiteCourses,
  getCoursesForMajor as getMockCoursesForMajor,
  getCoursesForMinor as getMockCoursesForMinor,
} from '../src/data/mockCourseData.ts';

const VALID_PLAN_SEMESTERS = new Set(['unassigned', 'fall', 'spring', 'summer']);
const MAX_NOTES_LENGTH = 1000;
const MAX_BULK_COURSES = 100;
/** Plan entry fields accepted by POST/PUT /api/plan. */
interface PlanFields {
  course_id?: string;
  plan_year?: number;
  plan_semester?: string;
  notes?: string | null;
}

type PlanFieldsResult = { fields: PlanFields; error?: undefined } | { error: string; fields?: undefined };

/** A plan entry kept in memory when no course plan database is configured. */
interface MemoryPlanEntry {
  entry_id: number;
  user_id: number;
  course_id: string;
  plan_year: number;
  plan_semester: string;
  notes: string | null;
  created_at: string;
}

export interface CourseRouterDeps {
  courseDb?: Kysely<CourseDatabase> | null;
  coursePlanDb?: Kysely<CoursePlanDatabase> | null;
  authenticateToken: RequestHandler;
  allowMemoryFallback?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates optional/partial plan entry fields shared by POST and PUT /api/plan.
 * Returns `{ fields }` on success or `{ error }` on validation failure.
 */
function validatePlanFields(
  body: Record<string, unknown>,
  { requireCourseId = false } = {},
): PlanFieldsResult {
  const fields: PlanFields = {};

  if (requireCourseId) {
    if (typeof body.course_id !== 'string' || body.course_id.trim().length === 0) {
      return { error: 'course_id must be a non-empty string.' };
    }
    fields.course_id = body.course_id.trim();
  }

  if (body.plan_year !== undefined) {
    if (
      typeof body.plan_year !== 'number' ||
      !Number.isInteger(body.plan_year) ||
      body.plan_year < 0 ||
      body.plan_year > 10
    ) {
      return { error: 'plan_year must be an integer between 0 and 10.' };
    }
    fields.plan_year = body.plan_year;
  }

  if (body.plan_semester !== undefined) {
    if (typeof body.plan_semester !== 'string' || !VALID_PLAN_SEMESTERS.has(body.plan_semester)) {
      return { error: "plan_semester must be one of 'unassigned', 'fall', 'spring', or 'summer'." };
    }
    fields.plan_semester = body.plan_semester;
  }

  if (body.notes !== undefined) {
    if (body.notes !== null && (typeof body.notes !== 'string' || body.notes.length > MAX_NOTES_LENGTH)) {
      return { error: `notes must be null or a string of at most ${MAX_NOTES_LENGTH} characters.` };
    }
    fields.notes = body.notes;
  }

  return { fields };
}

/**
 * Resolves the authenticated user's ID or responds with 401.
 */
function requireUserId(req: Request, res: Response): number | null {
  const userId = getCurrentUserId(req);
  if (userId === null) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  return userId;
}

/**
 * Parses a positive integer route parameter, returning null if invalid.
 */
function parsePositiveInt(val: unknown): number | null {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Looks up a plan entry by ID and verifies ownership by `userId` (in-memory store).
 * Sends 404 or 403 and returns null if missing or owned by another user.
 */
function findOwnedEntryIndex(
  planEntries: MemoryPlanEntry[],
  entryId: unknown,
  userId: number,
  res: Response,
): number | null {
  const index = planEntries.findIndex((e) => String(e.entry_id) === String(entryId));
  if (index === -1) {
    res.status(404).json({ error: 'Plan entry not found.' });
    return null;
  }
  if (planEntries[index].user_id !== userId) {
    res.status(403).json({ error: 'Forbidden: you do not own this plan entry.' });
    return null;
  }
  return index;
}

/**
 * Fetches an entry from course_plan_db and enforces ownership (404 / 403).
 */
async function fetchOwnedDbEntry(
  coursePlanDb: Kysely<CoursePlanDatabase>,
  rawEntryId: unknown,
  userId: number,
  res: Response,
) {
  const entryId = parsePositiveInt(rawEntryId);
  if (entryId === null) {
    res.status(404).json({ error: 'Plan entry not found.' });
    return null;
  }

  const existing = await coursePlanDb
    .selectFrom('course_plan_entries')
    .selectAll()
    .where('entry_id', '=', entryId)
    .executeTakeFirst();

  if (!existing) {
    res.status(404).json({ error: 'Plan entry not found.' });
    return null;
  }
  if (existing.user_id !== userId) {
    res.status(403).json({ error: 'Forbidden: you do not own this plan entry.' });
    return null;
  }
  return existing;
}

/**
 * Course catalog and course plan API.
 *
 * Uses courseDB and coursePlanDB when configured, returning 500 on DB errors
 * without silently falling back to memory. In-memory mock stores are only used
 * when the corresponding DB handle is null and allowMemoryFallback is enabled.

 */
export function createCourseRouter(deps?: CourseRouterDeps) {
  const {
    courseDb = null,
    coursePlanDb = null,
    authenticateToken,
    allowMemoryFallback = false,
  }: Partial<CourseRouterDeps> = deps ?? {};
  if (typeof authenticateToken !== 'function') {
    throw new Error('createCourseRouter requires an authenticateToken middleware.');
  }

  const router = Router();
  const planEntries: MemoryPlanEntry[] = [];
  let nextEntryId = 1;

  async function handleCatalogRead<T>(
    res: Response,
    dbHandler: (db: Kysely<CourseDatabase>) => Promise<T>,
    mockHandler: () => unknown,
    errorMessage: string,
  ) {
    if (courseDb) {
      try {
        const data = await dbHandler(courseDb);
        return res.json(data);
      } catch (err) {
        const { statusCode, message } = errorFields(err);
        if (statusCode === 400) {
          return res.status(400).json({ error: message });
        }
        console.error(`[UniVerse CourseAPI] ${errorMessage}:`, err);
        return res.status(500).json({ error: errorMessage });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course database is not configured.' });
    }

    return res.json(mockHandler());
  }

  router.get('/api/departments', (_req, res) =>
    handleCatalogRead(
      res,
      (db) => getDepartments(db),
      () => mockDepartments,
      'Failed to load departments.'
    )
  );

  router.get('/api/courses', (req, res) => {
    const { department, level, credits, q } = req.query;

    return handleCatalogRead(
      res,
      (db) =>
        getCourses(db, {
          department: typeof department === 'string' ? department : undefined,
          level: typeof level === 'string' ? level : undefined,
          credits:
            credits && credits !== 'ALL' && Number.isFinite(Number(credits))
              ? Number(credits)
              : undefined,
          q: typeof q === 'string' ? q : undefined,
        }),
      () => {
        let results = [...mockCourses];
        if (department && department !== 'ALL') {
          results = results.filter((c) => c.alpha_code === department);
        }
        if (level && level !== 'ALL') {
          results = results.filter((c) => c.numeric_code.charAt(0) === String(level).charAt(0));
        }
        if (credits && credits !== 'ALL') {
          results = results.filter((c) => c.credit_hours === parseInt(String(credits), 10));
        }
        if (typeof q === 'string' && q.trim() !== '') {
          const term = q.toLowerCase();
          results = results.filter((c) => {
            const code = `${c.alpha_code} ${c.numeric_code}`.toLowerCase();
            return (
              code.includes(term) ||
              c.title.toLowerCase().includes(term) ||
              (c.description || '').toLowerCase().includes(term)
            );
          });
        }
        return results;
      },
      'Failed to load courses.'
    );
  });

  router.get('/api/courses/prerequisites', (_req, res) =>
    handleCatalogRead(
      res,
      (db) => db.selectFrom('prerequisites').select(['course_id', 'required_course_id']).execute(),
      () => mockPrerequisites,
      'Failed to load prerequisites.'
    )
  );

  router.get('/api/courses/:courseId/prerequisites', (req, res) =>
    handleCatalogRead(
      res,
      async (db) => {
        if (!UUID_RE.test(req.params.courseId)) {
          throw httpError('courseId must be a valid UUID.', 400);
        }
        return getPrerequisitesForCourse(db, req.params.courseId);
      },
      () => getPrerequisiteCourses(req.params.courseId),
      'Failed to load course prerequisites.'
    )
  );

  router.get('/api/majors', (req, res) => {
    const includeCourses = req.query.include === 'courses';
    return handleCatalogRead(
      res,
      (db) => (includeCourses ? getMajorsWithCourses(db) : getMajors(db)),
      () => (includeCourses
        ? mockMajors.map((major) => ({ ...major, courses: getMockCoursesForMajor(major.major_id) }))
        : mockMajors),
      'Failed to load majors.'
    );
  });

  router.get('/api/majors/:majorId/courses', (req, res) =>
    handleCatalogRead(
      res,
      async (db) => {
        if (!UUID_RE.test(req.params.majorId)) {
          throw httpError('majorId must be a valid UUID.', 400);
        }
        return getCoursesForMajor(db, req.params.majorId);
      },
      () => getMockCoursesForMajor(req.params.majorId),
      'Failed to load major courses.'
    )
  );

  router.get('/api/minors', (req, res) => {
    const includeCourses = req.query.include === 'courses';
    return handleCatalogRead(
      res,
      (db) => (includeCourses ? getMinorsWithCourses(db) : getMinors(db)),
      () => (includeCourses
        ? mockMinors.map((minor) => ({ ...minor, courses: getMockCoursesForMinor(minor.minor_id) }))
        : mockMinors),
      'Failed to load minors.'
    );
  });

  router.get('/api/minors/:minorId/courses', (req, res) =>
    handleCatalogRead(
      res,
      async (db) => {
        if (!UUID_RE.test(req.params.minorId)) {
          throw httpError('minorId must be a valid UUID.', 400);
        }
        return getCoursesForMinor(db, req.params.minorId);
      },
      () => getMockCoursesForMinor(req.params.minorId),
      'Failed to load minor courses.'
    )
  );

  router.get('/api/plan', authenticateToken, async (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    if (coursePlanDb) {
      try {
        const entries = await getPlanEntriesByUserId(coursePlanDb, userId);
        return res.json(entries);
      } catch (err) {
        console.error('[UniVerse CoursePlan] Failed to fetch plan entries:', err);
        return res.status(500).json({ error: 'Failed to load plan entries.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course plan database is not configured.' });
    }

    const entries = planEntries.filter((e) => e.user_id === userId);
    return res.json(entries);
  });

  router.post('/api/plan', authenticateToken, async (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const body: Record<string, unknown> = req.body && typeof req.body === 'object' ? req.body : {};
    const validation = validatePlanFields(body, { requireCourseId: true });
    if (validation.error !== undefined) {
      return res.status(400).json({ error: validation.error });
    }
    const { fields } = validation;
    // requireCourseId guarantees a course_id.
    const courseId = fields.course_id as string;

    if (coursePlanDb) {
      if (!UUID_RE.test(courseId)) {
        return res.status(400).json({ error: 'course_id must be a valid UUID.' });
      }

      try {
        const existing = await coursePlanDb
          .selectFrom('course_plan_entries')
          .selectAll()
          .where('user_id', '=', userId)
          .where('course_id', '=', courseId)
          .executeTakeFirst();

        if (existing) {
          return res.status(200).json(existing);
        }

        const newEntry = await createPlanEntry(coursePlanDb, {
          user_id: userId,
          course_id: courseId,
          plan_year: fields.plan_year ?? 0,
          plan_semester: fields.plan_semester ?? 'unassigned',
          notes: fields.notes ?? null,
        });
        return res.status(201).json(newEntry);
      } catch (err) {
        if (errorFields(err).code === '23505') {
          return res.status(409).json({ error: 'Course plan entry already exists in this slot.' });
        }
        console.error('[UniVerse CoursePlan] Failed to create plan entry:', err);
        return res.status(500).json({ error: 'Failed to create plan entry.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course plan database is not configured.' });
    }

    const existing = planEntries.find(
      (e) => e.user_id === userId && e.course_id === courseId
    );
    if (existing) {
      return res.status(200).json(existing);
    }

    const newEntry: MemoryPlanEntry = {
      entry_id: nextEntryId++,
      user_id: userId,
      course_id: courseId,
      plan_year: fields.plan_year ?? 0,
      plan_semester: fields.plan_semester ?? 'unassigned',
      notes: fields.notes ?? null,
      created_at: new Date().toISOString(),
    };
    planEntries.push(newEntry);
    return res.status(201).json(newEntry);
  });

  router.post('/api/plan/bulk', authenticateToken, async (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const body: Record<string, unknown> = req.body && typeof req.body === 'object' ? req.body : {};
    if (!Array.isArray(body.course_ids) || body.course_ids.length === 0) {
      return res.status(400).json({ error: 'course_ids must be a non-empty array of course IDs.' });
    }
    if (body.course_ids.length > MAX_BULK_COURSES) {
      return res.status(400).json({ error: `Cannot add more than ${MAX_BULK_COURSES} courses at once.` });
    }

    const dedupedIds: string[] = [];
    const seen = new Set<string>();
    for (const rawId of body.course_ids) {
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        return res.status(400).json({ error: 'Every course_id in course_ids must be a non-empty string.' });
      }
      const trimmed = rawId.trim();
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        dedupedIds.push(trimmed);
      }
    }

    const validation = validatePlanFields(body, { requireCourseId: false });
    if (validation.error !== undefined) {
      return res.status(400).json({ error: validation.error });
    }
    const { fields } = validation;

    const slot = {
      plan_year: fields.plan_year ?? 0,
      plan_semester: fields.plan_semester ?? 'unassigned',
      notes: fields.notes ?? null,
    };

    if (coursePlanDb) {
      if (dedupedIds.some((id) => !UUID_RE.test(id))) {
        return res.status(400).json({ error: 'Every course_id must be a valid UUID.' });
      }

      try {
        const { created, existing } = await createPlanEntriesBulk(coursePlanDb, userId, dedupedIds, slot);
        return res.status(created.length > 0 ? 201 : 200).json({
          entries: [...existing, ...created],
          addedCount: created.length,
          skippedCount: existing.length,
        });
      } catch (err) {
        console.error('[UniVerse CoursePlan] Failed to bulk-create plan entries:', err);
        return res.status(500).json({ error: 'Failed to add courses to plan.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course plan database is not configured.' });
    }

    const existing = planEntries.filter(
      (e) => e.user_id === userId && seen.has(e.course_id)
    );
    const existingIds = new Set(existing.map((e) => e.course_id));
    const created: MemoryPlanEntry[] = [];
    for (const course_id of dedupedIds) {
      if (existingIds.has(course_id)) continue;
      const newEntry = {
        entry_id: nextEntryId++,
        user_id: userId,
        course_id,
        plan_year: slot.plan_year,
        plan_semester: slot.plan_semester,
        notes: slot.notes,
        created_at: new Date().toISOString(),
      };
      planEntries.push(newEntry);
      created.push(newEntry);
    }

    return res.status(created.length > 0 ? 201 : 200).json({
      entries: [...existing, ...created],
      addedCount: created.length,
      skippedCount: existing.length,
    });
  });

  router.put('/api/plan/:entryId', authenticateToken, async (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const body: Record<string, unknown> = req.body && typeof req.body === 'object' ? req.body : {};

    if (coursePlanDb) {
      try {
        const existing = await fetchOwnedDbEntry(coursePlanDb, req.params.entryId, userId, res);
        if (!existing) return;

        const validation = validatePlanFields(body);
        if (validation.error !== undefined) {
          return res.status(400).json({ error: validation.error });
        }
        const { fields } = validation;

        if (Object.keys(fields).length === 0) {
          return res.json(existing);
        }

        const updated = await updatePlanEntry(coursePlanDb, existing.entry_id, fields);
        return res.json(updated ?? existing);
      } catch (err) {
        if (errorFields(err).code === '23505') {
          return res.status(409).json({ error: 'Course already exists in the target semester slot.' });
        }
        console.error('[UniVerse CoursePlan] Failed to update plan entry:', err);
        return res.status(500).json({ error: 'Failed to update plan entry.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course plan database is not configured.' });
    }

    const index = findOwnedEntryIndex(planEntries, req.params.entryId, userId, res);
    if (index === null) return;

    const validation = validatePlanFields(body);
    if (validation.error !== undefined) {
      return res.status(400).json({ error: validation.error });
    }
    const { fields } = validation;

    planEntries[index] = {
      ...planEntries[index],
      ...fields,
    };
    return res.json(planEntries[index]);
  });

  router.delete('/api/plan/:entryId', authenticateToken, async (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    if (coursePlanDb) {
      try {
        const existing = await fetchOwnedDbEntry(coursePlanDb, req.params.entryId, userId, res);
        if (!existing) return;

        await deletePlanEntry(coursePlanDb, existing.entry_id);
        return res.json({ success: true });
      } catch (err) {
        console.error('[UniVerse CoursePlan] Failed to delete plan entry:', err);
        return res.status(500).json({ error: 'Failed to delete plan entry.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Course plan database is not configured.' });
    }

    const index = findOwnedEntryIndex(planEntries, req.params.entryId, userId, res);
    if (index === null) return;

    planEntries.splice(index, 1);
    return res.json({ success: true });
  });

  return router;
}
