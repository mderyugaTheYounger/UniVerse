import 'dotenv/config';
import type { Kysely } from 'kysely';
import { createUserDB, up as migrateUserDB } from './userDB.ts';
import { createCourseDB, up as migrateCourseDB } from './courseDB.ts';
import { createCoursePlanDB, up as migrateCoursePlanDB } from './coursePlanDB.ts';
import { createForumDB, up as migrateForumDB } from './forumDB.ts';
import { createRoommateDB, up as migrateRoommateDB } from './roommateDB.ts';
import { createMapTackDB, up as migrateMapTackDB } from './mapTackDB.ts';

interface MigrationTarget {
  name: string;
  envVar: string;
  create: (connectionString: string) => Kysely<any>;
  up: (db: Kysely<any>) => Promise<void>;
}

const TARGETS: MigrationTarget[] = [
  {
    name: 'user-db',
    envVar: 'USER_DATABASE_URL',
    create: (url) => createUserDB(url),
    up: migrateUserDB,
  },
  {
    name: 'course-db',
    envVar: 'COURSE_DATABASE_URL',
    create: (url) => createCourseDB(url),
    up: migrateCourseDB,
  },
  {
    name: 'course-plan-db',
    envVar: 'COURSE_PLAN_DATABASE_URL',
    create: (url) => createCoursePlanDB(url),
    up: migrateCoursePlanDB,
  },
  {
    name: 'forum-db',
    envVar: 'FORUM_DATABASE_URL',
    create: (url) => createForumDB(url),
    up: migrateForumDB,
  },
  {
    name: 'roommate-db',
    envVar: 'ROOMMATE_DATABASE_URL',
    create: (url) => createRoommateDB(url),
    up: migrateRoommateDB,
  },
  {
    name: 'map-tack-db',
    envVar: 'MAP_TACK_DATABASE_URL',
    create: (url) => createMapTackDB(url),
    up: migrateMapTackDB,
  },
];

async function runMigrations(): Promise<void> {
  let failed = false;

  for (const target of TARGETS) {
    const url = process.env[target.envVar];
    if (!url) {
      console.log(`[db:migrate] Skipping ${target.name} (${target.envVar} is not set).`);
      continue;
    }

    const db = target.create(url);
    try {
      await target.up(db);
      console.log(`[db:migrate] Migrated ${target.name} successfully.`);
    } catch (err) {
      failed = true;
      console.error(`[db:migrate] Failed to migrate ${target.name}:`, err);
    } finally {
      await db.destroy().catch(() => {});
    }
  }

  if (failed) {
    process.exitCode = 1;
  }
}

runMigrations().catch((err) => {
  console.error('[db:migrate] Unexpected error:', err);
  process.exit(1);
});
