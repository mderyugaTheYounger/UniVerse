import {
  type Generated,
  type Selectable,
  type Insertable,
  type Updateable,
  type SelectQueryBuilder,
  Kysely,
  PostgresDialect,
  sql,
} from 'kysely';
import type { Migration } from 'kysely/migration';
import { Pool, type PoolConfig } from 'pg';

// ============================================================================
// Table Schema Interfaces (as described in UniVerse/docs/ERD.md)
// ============================================================================

/**
 * Roommate Preferences table schema
 * Represents living habit preferences set by a student for roommate matching.
 * Enforces a one-to-one (optional) relationship with a user (USER ||--o| ROOMMATE_PREFERENCE in ERD).
 */
export interface RoommatePreferenceTable {
  /** Unique roommate preference record identifier */
  preference_id: Generated<number>;
  /** User identifier association (unique: one preference profile per user) */
  user_id: number;
  /** Whether the student is actively seeking a roommate */
  is_seeking: Generated<boolean>;
  /** Maximum monthly rent budget in USD */
  budget_max: number | null;
  /** Sleep schedule preference (e.g. 'early_bird', 'night_owl', 'flexible') */
  sleep_schedule: string | null;
  /** Cleanliness preference (e.g. 'neat', 'moderate', 'relaxed') */
  cleanliness: string | null;
  /** Whether living with pets is acceptable */
  pets_ok: Generated<boolean>;
  /** Whether living with smoking/smokers is acceptable */
  smoking_ok: Generated<boolean>;
  /** Detailed pet policy label (e.g. 'No pets', 'Has pet', 'Pet friendly') */
  pet_policy: string | null;
  /** Detailed smoking policy label (e.g. 'No', 'Outside only', 'Yes') */
  smoking_policy: string | null;
  /** Study habit preference */
  study_habit: string | null;
  /** Social habit preference */
  social_habit: string | null;
  /** Overnight guest policy */
  overnight_guests: string | null;
  /** Target move-in term (e.g. 'Fall 2027') */
  move_in_term: string | null;
  /** Free-text housing preference / complex summary */
  housing_preference: string | null;
  /** List of preferred campus areas */
  preferred_areas: Generated<string[]>;
  /** List of preferred amenities */
  amenities: Generated<string[]>;
  /** Academic major */
  major: string | null;
  /** Degree level (e.g. 'Undergraduate', 'Graduate', 'Doctoral') */
  degree_level: string | null;
  /** Expected graduation year */
  graduation_year: number | null;
  /** Roommate search bio */
  bio: string | null;
  /** Comma-separated interests/hobbies */
  interests: string | null;
  /** Timestamp when the preference record was created */
  created_at: Generated<Date>;
  /** Timestamp when the preference record was last updated */
  updated_at: Generated<Date>;
}

/**
 * Saved / bookmarked roommate candidates per user.
 */
export interface SavedRoommateTable {
  user_id: number;
  target_user_id: number;
  created_at: Generated<Date>;
}

/**
 * Peer-to-peer roommate outreach / connection requests.
 */
export type RoommateRequestStatus = 'pending' | 'accepted' | 'declined';

export interface RoommateRequestTable {
  request_id: Generated<number>;
  sender_id: number;
  receiver_id: number;
  message: string;
  status: Generated<RoommateRequestStatus>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

// ============================================================================
// Database Interface
// ============================================================================

/**
 * Database schema definition for Roommate entities using Kysely.
 * Supports both plural and singular table names for convenience and ERD alignment.
 */
export interface RoommateDatabase {
  // Plural table names (standard SQL convention)
  roommate_preferences: RoommatePreferenceTable;
  saved_roommates: SavedRoommateTable;
  roommate_requests: RoommateRequestTable;

  // Singular names (matching ERD entities; created as views)
  roommate_preference: RoommatePreferenceTable;
}

/** Convenience aliases for RoommateDatabase */
export type Database = RoommateDatabase;
export type DB = RoommateDatabase;

// ============================================================================
// Selectable / Insertable / Updateable Row Types
// ============================================================================

export type RoommatePreference = Selectable<RoommatePreferenceTable>;
export type NewRoommatePreference = Insertable<RoommatePreferenceTable>;
export type RoommatePreferenceUpdate = Updateable<RoommatePreferenceTable>;

export type SavedRoommate = Selectable<SavedRoommateTable>;
export type RoommateRequest = Selectable<RoommateRequestTable>;

/** Filter and search options for the roommate finder feature */
export interface RoommateFilterOptions {
  /** Exclude a specific user from the results (e.g. the searching user) */
  excludeUserId?: number;
  /** When true, only return users with is_seeking = true */
  onlySeeking?: boolean;
  /** Minimum monthly budget filter */
  minBudget?: number;
  /** Maximum monthly budget filter */
  maxBudget?: number;
  /** Filter by sleep schedule (e.g. 'early_bird', 'night_owl', 'flexible') */
  sleepSchedule?: string;
  /** Filter by cleanliness preference (e.g. 'neat', 'moderate', 'relaxed') */
  cleanliness?: string;
  /** Filter by pet friendliness */
  petsOk?: boolean;
  /** Filter by smoking friendliness */
  smokingOk?: boolean;
  /** Case-insensitive keyword search across major, bio, interests, housing_preference */
  searchQuery?: string;
  /** Maximum number of records to return */
  limit?: number;
  /** Pagination offset */
  offset?: number;
}

// ============================================================================
// Schema Migration & DDL Functions for PostgreSQL
// ============================================================================

/**
 * Migration up: creates PostgreSQL tables, constraints, indexes, and views for Roommate domain.
 */
export async function up(db: Kysely<any>): Promise<void> {
  // 1. Roommate preferences table
  await db.schema
    .createTable('roommate_preferences')
    .ifNotExists()
    .addColumn('preference_id', 'serial', (col) => col.primaryKey())
    .addColumn('user_id', 'integer', (col) => col.notNull())
    .addColumn('is_seeking', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('budget_max', 'integer')
    .addColumn('sleep_schedule', 'varchar(50)')
    .addColumn('cleanliness', 'varchar(50)')
    .addColumn('pets_ok', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('smoking_ok', 'boolean', (col) => col.defaultTo(false).notNull())
    .addColumn('pet_policy', 'varchar(30)')
    .addColumn('smoking_policy', 'varchar(30)')
    .addColumn('study_habit', 'varchar(50)')
    .addColumn('social_habit', 'varchar(50)')
    .addColumn('overnight_guests', 'varchar(50)')
    .addColumn('move_in_term', 'varchar(50)')
    .addColumn('housing_preference', 'varchar(255)')
    .addColumn('preferred_areas', 'jsonb', (col) => col.defaultTo(sql`'[]'::jsonb`).notNull())
    .addColumn('amenities', 'jsonb', (col) => col.defaultTo(sql`'[]'::jsonb`).notNull())
    .addColumn('major', 'varchar(150)')
    .addColumn('degree_level', 'varchar(50)')
    .addColumn('graduation_year', 'integer')
    .addColumn('bio', 'text')
    .addColumn('interests', 'text')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .addCheckConstraint(
      'chk_roommate_pref_valid_budget',
      sql`budget_max IS NULL OR budget_max >= 0`
    )
    .execute();

  // Unique constraint for 1-to-1 relationship between User and Roommate Preference (USER ||--o| ROOMMATE_PREFERENCE)
  await db.schema
    .createIndex('idx_roommate_preferences_user_unique')
    .ifNotExists()
    .on('roommate_preferences')
    .column('user_id')
    .unique()
    .execute();

  // Index on budget_max and is_seeking for filtered queries
  await db.schema
    .createIndex('idx_roommate_preferences_seeking')
    .ifNotExists()
    .on('roommate_preferences')
    .column('is_seeking')
    .execute();

  await db.schema
    .createIndex('idx_roommate_preferences_budget_max')
    .ifNotExists()
    .on('roommate_preferences')
    .column('budget_max')
    .execute();

  // Views for compatibility with singular ERD entity name (ROOMMATE_PREFERENCE)
  await db.schema
    .createView('roommate_preference')
    .orReplace()
    .as(db.selectFrom('roommate_preferences').selectAll())
    .execute();

  // 2. Saved roommates table
  await db.schema
    .createTable('saved_roommates')
    .ifNotExists()
    .addColumn('user_id', 'integer', (col) => col.notNull())
    .addColumn('target_user_id', 'integer', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .addPrimaryKeyConstraint('pk_saved_roommates', ['user_id', 'target_user_id'])
    .addCheckConstraint('chk_saved_roommates_not_self', sql`user_id <> target_user_id`)
    .execute();

  // 3. Roommate outreach / connection requests table
  await db.schema
    .createTable('roommate_requests')
    .ifNotExists()
    .addColumn('request_id', 'serial', (col) => col.primaryKey())
    .addColumn('sender_id', 'integer', (col) => col.notNull())
    .addColumn('receiver_id', 'integer', (col) => col.notNull())
    .addColumn('message', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(20)', (col) => col.defaultTo('pending').notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .addCheckConstraint('chk_roommate_requests_not_self', sql`sender_id <> receiver_id`)
    .addCheckConstraint(
      'chk_roommate_requests_status',
      sql`status IN ('pending', 'accepted', 'declined')`
    )
    .execute();

  await db.schema
    .createIndex('idx_roommate_requests_receiver')
    .ifNotExists()
    .on('roommate_requests')
    .columns(['receiver_id', 'status'])
    .execute();

  await db.schema
    .createIndex('idx_roommate_requests_sender')
    .ifNotExists()
    .on('roommate_requests')
    .column('sender_id')
    .execute();

  // Resolve any legacy duplicate pending requests (keep oldest, delete newer)
  // before enforcing the partial unique index.
  await sql`
    WITH ranked AS (
      SELECT request_id,
             ROW_NUMBER() OVER (
               PARTITION BY sender_id, receiver_id
               ORDER BY created_at ASC, request_id ASC
             ) AS rn
      FROM roommate_requests
      WHERE status = 'pending'
    )
    DELETE FROM roommate_requests
    WHERE request_id IN (SELECT request_id FROM ranked WHERE rn > 1)
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_roommate_pending_request
      ON roommate_requests (sender_id, receiver_id)
      WHERE status = 'pending'
  `.execute(db);
}

/**
 * Migration down: drops views and tables in reverse dependency order.
 */
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('roommate_requests').ifExists().cascade().execute();
  await db.schema.dropTable('saved_roommates').ifExists().cascade().execute();
  await db.schema.dropView('roommate_preference').ifExists().execute();
  await db.schema.dropTable('roommate_preferences').ifExists().cascade().execute();
}

/** Alias functions for schema creation and teardown */
export const createRoommateSchema = up;
export const dropRoommateSchema = down;

/** Kysely Migration object export */
export const roommateMigration: Migration = {
  up,
  down,
};

// ============================================================================
// Kysely Postgres Client Helper
// ============================================================================

/**
 * Creates and configures a Kysely instance connected to PostgreSQL for RoommateDatabase.
 *
 * @param config - PostgreSQL PoolConfig, connection string URI, or existing pg.Pool instance.
 *                 Defaults to ROOMMATE_DATABASE_URL environment variable if omitted.
 * @returns Fully typed Kysely<RoommateDatabase> instance
 *
 * @example
 * ```ts
 * const db = createRoommateDB({
 *   connectionString: process.env.ROOMMATE_DATABASE_URL,
 * });
 *
 * const prefs = await db.selectFrom('roommate_preferences').selectAll().execute();
 * ```
 */
export function createRoommateDB(config?: PoolConfig | string | Pool): Kysely<RoommateDatabase> {
  const ssl =
    process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
      : undefined;

  let pool: Pool;
  if (config instanceof Pool) {
    pool = config;
  } else if (typeof config === 'string') {
    pool = new Pool({ connectionString: config, ssl });
  } else if (config) {
    pool = new Pool({ ssl, ...config });
  } else {
    const connectionString = process.env.ROOMMATE_DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'ROOMMATE_DATABASE_URL is not set. Provide a connection string or set it in .env.'
      );
    }
    pool = new Pool({ connectionString, ssl });
  }

  // A dropped idle connection (database restart, network blip) arrives as a pool
  // 'error' event, which stops the process if nothing listens. The pool opens a
  // new connection on the next query.
  pool.on('error', (err) => {
    console.error('[roommate-db] Database connection lost:', err.message);
  });

  return new Kysely<RoommateDatabase>({
    dialect: new PostgresDialect({
      pool,
    }),
  });
}

// ============================================================================
// Query Helper Functions
// ============================================================================

/**
 * Retrieves roommate preferences for a specific user.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param userId - Target user identifier
 * @returns RoommatePreference record or undefined if not set
 */
export async function getRoommatePreferenceByUserId(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<RoommatePreference | undefined> {
  return await db
    .selectFrom('roommate_preferences')
    .selectAll()
    .where('user_id', '=', userId)
    .executeTakeFirst();
}

/**
 * Retrieves roommate preferences by preference record ID.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param preferenceId - Primary key preference identifier
 * @returns RoommatePreference record or undefined if not found
 */
export async function getRoommatePreferenceById(
  db: Kysely<RoommateDatabase>,
  preferenceId: number
): Promise<RoommatePreference | undefined> {
  return await db
    .selectFrom('roommate_preferences')
    .selectAll()
    .where('preference_id', '=', preferenceId)
    .executeTakeFirst();
}

/**
 * Inserts or updates (upserts) roommate preferences for a user.
 * If preferences for the user already exist, updates the fields and bumps updated_at.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param preference - New preference values
 * @returns The persisted RoommatePreference row
 */
export async function upsertRoommatePreference(
  db: Kysely<RoommateDatabase>,
  preference: NewRoommatePreference
): Promise<RoommatePreference> {
  const prepared: NewRoommatePreference = {
    ...preference,
    preferred_areas:
      preference.preferred_areas !== undefined
        ? (JSON.stringify(preference.preferred_areas) as unknown as string[])
        : undefined,
    amenities:
      preference.amenities !== undefined
        ? (JSON.stringify(preference.amenities) as unknown as string[])
        : undefined,
  };

  return await db
    .insertInto('roommate_preferences')
    .values(prepared)
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet((eb) => ({
        is_seeking: preference.is_seeking !== undefined ? preference.is_seeking : eb.ref('excluded.is_seeking'),
        budget_max: preference.budget_max !== undefined ? preference.budget_max : eb.ref('excluded.budget_max'),
        sleep_schedule: preference.sleep_schedule !== undefined ? preference.sleep_schedule : eb.ref('excluded.sleep_schedule'),
        cleanliness: preference.cleanliness !== undefined ? preference.cleanliness : eb.ref('excluded.cleanliness'),
        pets_ok: preference.pets_ok !== undefined ? preference.pets_ok : eb.ref('excluded.pets_ok'),
        smoking_ok: preference.smoking_ok !== undefined ? preference.smoking_ok : eb.ref('excluded.smoking_ok'),
        pet_policy: preference.pet_policy !== undefined ? preference.pet_policy : eb.ref('excluded.pet_policy'),
        smoking_policy: preference.smoking_policy !== undefined ? preference.smoking_policy : eb.ref('excluded.smoking_policy'),
        study_habit: preference.study_habit !== undefined ? preference.study_habit : eb.ref('excluded.study_habit'),
        social_habit: preference.social_habit !== undefined ? preference.social_habit : eb.ref('excluded.social_habit'),
        overnight_guests: preference.overnight_guests !== undefined ? preference.overnight_guests : eb.ref('excluded.overnight_guests'),
        move_in_term: preference.move_in_term !== undefined ? preference.move_in_term : eb.ref('excluded.move_in_term'),
        housing_preference: preference.housing_preference !== undefined ? preference.housing_preference : eb.ref('excluded.housing_preference'),
        preferred_areas: preference.preferred_areas !== undefined ? prepared.preferred_areas : eb.ref('excluded.preferred_areas'),
        amenities: preference.amenities !== undefined ? prepared.amenities : eb.ref('excluded.amenities'),
        major: preference.major !== undefined ? preference.major : eb.ref('excluded.major'),
        degree_level: preference.degree_level !== undefined ? preference.degree_level : eb.ref('excluded.degree_level'),
        graduation_year: preference.graduation_year !== undefined ? preference.graduation_year : eb.ref('excluded.graduation_year'),
        bio: preference.bio !== undefined ? preference.bio : eb.ref('excluded.bio'),
        interests: preference.interests !== undefined ? preference.interests : eb.ref('excluded.interests'),
        updated_at: sql`CURRENT_TIMESTAMP`,
      }))
    )
    .returningAll()
    .executeTakeFirstOrThrow();
}

/**
 * Updates an existing roommate preference record by user ID.
 * Automatically updates `updated_at` to the current timestamp.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param userId - Target user identifier
 * @param update - Fields to update
 * @returns The updated RoommatePreference row, or undefined if no record found
 */
export async function updateRoommatePreference(
  db: Kysely<RoommateDatabase>,
  userId: number,
  update: RoommatePreferenceUpdate
): Promise<RoommatePreference | undefined> {
  return await db
    .updateTable('roommate_preferences')
    .set({
      ...update,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where('user_id', '=', userId)
    .returningAll()
    .executeTakeFirst();
}

/**
 * Deletes a user's roommate preference profile.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param userId - Target user identifier
 * @returns True if a record was deleted, false otherwise
 */
export async function deleteRoommatePreference(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<boolean> {
  const result = await db
    .deleteFrom('roommate_preferences')
    .where('user_id', '=', userId)
    .executeTakeFirst();

  return (result.numDeletedRows ?? 0n) > 0n;
}

/**
 * Searches and filters roommate candidates based on living habits and budget.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param filters - Search criteria (budget range, sleep habits, cleanliness, pets, smoking)
 * @returns Array of matching RoommatePreference records sorted by latest update
 */
function applyRoommateFilters<O>(
  query: SelectQueryBuilder<RoommateDatabase, 'roommate_preferences', O>,
  filters: RoommateFilterOptions
): SelectQueryBuilder<RoommateDatabase, 'roommate_preferences', O> {
  let q = query;

  if (filters.excludeUserId !== undefined) {
    q = q.where('user_id', '!=', filters.excludeUserId);
  }

  if (filters.onlySeeking) {
    q = q.where('is_seeking', '=', true);
  }

  if (filters.minBudget !== undefined) {
    q = q.where((eb) =>
      eb.or([
        eb('budget_max', '>=', filters.minBudget!),
        eb('budget_max', 'is', null),
      ])
    );
  }

  if (filters.maxBudget !== undefined) {
    q = q.where((eb) =>
      eb.or([
        eb('budget_max', '<=', filters.maxBudget!),
        eb('budget_max', 'is', null),
      ])
    );
  }

  if (filters.sleepSchedule !== undefined) {
    q = q.where('sleep_schedule', '=', filters.sleepSchedule);
  }

  if (filters.cleanliness !== undefined) {
    q = q.where('cleanliness', '=', filters.cleanliness);
  }

  if (filters.petsOk !== undefined) {
    q = q.where('pets_ok', '=', filters.petsOk);
  }

  if (filters.smokingOk !== undefined) {
    q = q.where('smoking_ok', '=', filters.smokingOk);
  }

  if (filters.searchQuery && filters.searchQuery.trim() !== '') {
    const pattern = `%${filters.searchQuery.trim()}%`;
    q = q.where((eb) =>
      eb.or([
        eb('major', 'ilike', pattern),
        eb('bio', 'ilike', pattern),
        eb('interests', 'ilike', pattern),
        eb('housing_preference', 'ilike', pattern),
      ])
    );
  }

  return q;
}

/**
 * Searches and filters roommate candidates based on living habits and budget.
 *
 * @param db - Kysely RoommateDatabase instance
 * @param filters - Search criteria (budget range, sleep habits, cleanliness, pets, smoking)
 * @returns Array of matching RoommatePreference records sorted by latest update
 */
export async function findRoommateMatches(
  db: Kysely<RoommateDatabase>,
  filters: RoommateFilterOptions = {}
): Promise<RoommatePreference[]> {
  let query = applyRoommateFilters(
    db.selectFrom('roommate_preferences').selectAll(),
    filters
  );

  query = query.orderBy('updated_at', 'desc');

  if (filters.limit !== undefined) {
    query = query.limit(filters.limit);
  }

  if (filters.offset !== undefined) {
    query = query.offset(filters.offset);
  }

  return await query.execute();
}

/**
 * Paginated roommate search returning both matching records and total count.
 */
export async function queryRoommateMatches(
  db: Kysely<RoommateDatabase>,
  filters: RoommateFilterOptions = {}
): Promise<{ candidates: RoommatePreference[]; total: number }> {
  const candidates = await findRoommateMatches(db, filters);
  const countRow = await applyRoommateFilters(
    db.selectFrom('roommate_preferences').select((eb) => eb.fn.countAll<number>().as('count')),
    filters
  ).executeTakeFirst();

  return {
    candidates,
    total: Number(countRow?.count ?? candidates.length),
  };
}

/**
 * Retrieves multiple users' roommate preference rows by user IDs.
 */
export async function getRoommatePreferencesByUserIds(
  db: Kysely<RoommateDatabase>,
  userIds: number[]
): Promise<RoommatePreference[]> {
  if (userIds.length === 0) return [];
  return await db
    .selectFrom('roommate_preferences')
    .selectAll()
    .where('user_id', 'in', userIds)
    .execute();
}

// ============================================================================
// Saved Roommates Helpers
// ============================================================================

export async function getSavedRoommateIds(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<number[]> {
  const rows = await db
    .selectFrom('saved_roommates')
    .select('target_user_id')
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .execute();

  return rows.map((r) => r.target_user_id);
}

export async function saveRoommate(
  db: Kysely<RoommateDatabase>,
  userId: number,
  targetUserId: number
): Promise<void> {
  await db
    .insertInto('saved_roommates')
    .values({ user_id: userId, target_user_id: targetUserId })
    .onConflict((oc) => oc.columns(['user_id', 'target_user_id']).doNothing())
    .execute();
}

export async function unsaveRoommate(
  db: Kysely<RoommateDatabase>,
  userId: number,
  targetUserId: number
): Promise<boolean> {
  const result = await db
    .deleteFrom('saved_roommates')
    .where('user_id', '=', userId)
    .where('target_user_id', '=', targetUserId)
    .executeTakeFirst();

  return (result.numDeletedRows ?? 0n) > 0n;
}

// ============================================================================
// Roommate Connection Request Helpers
// ============================================================================

export async function createRoommateRequest(
  db: Kysely<RoommateDatabase>,
  senderId: number,
  receiverId: number,
  message: string
): Promise<RoommateRequest> {
  return await db
    .insertInto('roommate_requests')
    .values({
      sender_id: senderId,
      receiver_id: receiverId,
      message,
      status: 'pending',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function getRoommateRequestsForUser(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<{ incoming: RoommateRequest[]; outgoing: RoommateRequest[] }> {
  const [incoming, outgoing] = await Promise.all([
    db
      .selectFrom('roommate_requests')
      .selectAll()
      .where('receiver_id', '=', userId)
      .orderBy('created_at', 'desc')
      .execute(),
    db
      .selectFrom('roommate_requests')
      .selectAll()
      .where('sender_id', '=', userId)
      .orderBy('created_at', 'desc')
      .execute(),
  ]);

  return { incoming, outgoing };
}

export async function getRoommateRequestById(
  db: Kysely<RoommateDatabase>,
  requestId: number
): Promise<RoommateRequest | undefined> {
  return await db
    .selectFrom('roommate_requests')
    .selectAll()
    .where('request_id', '=', requestId)
    .executeTakeFirst();
}

export async function getPendingRoommateRequest(
  db: Kysely<RoommateDatabase>,
  senderId: number,
  receiverId: number
): Promise<RoommateRequest | undefined> {
  return await db
    .selectFrom('roommate_requests')
    .selectAll()
    .where('sender_id', '=', senderId)
    .where('receiver_id', '=', receiverId)
    .where('status', '=', 'pending')
    .executeTakeFirst();
}

export async function updateRoommateRequestStatus(
  db: Kysely<RoommateDatabase>,
  requestId: number,
  status: RoommateRequestStatus
): Promise<RoommateRequest | undefined> {
  return await db
    .updateTable('roommate_requests')
    .set({
      status,
      updated_at: sql`CURRENT_TIMESTAMP`,
    })
    .where('request_id', '=', requestId)
    .where('status', '=', 'pending')
    .returningAll()
    .executeTakeFirst();
}

/**
 * Exports all roommate-domain data belonging to `userId`.
 */
export async function exportUserRoommateData(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<{
  preference: RoommatePreference | null;
  saved_roommate_ids: number[];
  requests: { incoming: RoommateRequest[]; outgoing: RoommateRequest[] };
}> {
  const [preference, saved_roommate_ids, requests] = await Promise.all([
    getRoommatePreferenceByUserId(db, userId),
    getSavedRoommateIds(db, userId),
    getRoommateRequestsForUser(db, userId),
  ]);

  return {
    preference: preference ?? null,
    saved_roommate_ids,
    requests,
  };
}

/**
 * Deletes all roommate-domain records for `userId` in a single transaction.
 */
export async function deleteUserRoommateData(
  db: Kysely<RoommateDatabase>,
  userId: number
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx
      .deleteFrom('roommate_requests')
      .where((eb) => eb.or([eb('sender_id', '=', userId), eb('receiver_id', '=', userId)]))
      .execute();

    await trx
      .deleteFrom('saved_roommates')
      .where((eb) => eb.or([eb('user_id', '=', userId), eb('target_user_id', '=', userId)]))
      .execute();

    await trx.deleteFrom('roommate_preferences').where('user_id', '=', userId).execute();
  });
}
