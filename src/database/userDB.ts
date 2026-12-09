import {
  type Generated,
  type Selectable,
  type Insertable,
  type Updateable,
  Kysely,
  PostgresDialect,
  sql,
} from 'kysely';
import type { Migration } from 'kysely/migration';
import { Pool, type PoolConfig } from 'pg';
import { newAccountTermsAcceptance } from '../auth/terms.ts';

// ============================================================================
// Table Schema Interfaces (as described in UniVerse/docs/ERD.md)
// ============================================================================

/**
 * Universities table schema
 * Represents the institutions that students belong to. Users are linked to a
 * university through their verified email domain.
 */
export interface UniversityTable {
  /** Unique university identifier */
  university_id: Generated<number>;
  /** Official university name */
  name: string;
  /** University email domain (e.g. 'uncc.edu') */
  email_domain: string;
  /** City where the campus is located */
  city: string;
  /** State where the campus is located */
  state: string;
}

/**
 * Users table schema
 * Represents a platform account (login credentials). Never store a plain-text
 * password: `password_hash` must hold a bcrypt/argon2 hash.
 */
export interface UserTable {
  /** Unique user identifier */
  user_id: Generated<number>;
  /** University foreign key association */
  university_id: number;
  /** Login email address (unique) */
  email: string;
  /** Salted password hash (bcrypt/argon2), or null for OAuth users */
  password_hash: string | null;
  /** Name shown to other users */
  display_name: string;
  /** Unique Google Subject identifier (sub) from OIDC */
  google_id?: string | null;
  /** Profile avatar picture URL */
  avatar_url?: string | null;
  /** Auth provider (e.g. 'local' | 'google') */
  auth_provider?: string;
  terms_version?: string | null;
  terms_accepted_at?: Date | null;
  /** S3 object key of the profile picture; null until an upload is requested */
  s3_object_key: string | null;
  /** Upload in progress; replaces `s3_object_key` once confirmed */
  pending_s3_object_key: string | null;
  /** Profile picture upload lifecycle (see UploadStatus) */
  upload_status: Generated<UploadStatus>;
  /** Account creation timestamp */
  created_at: Generated<Date>;
}

/**
 * Profile picture upload lifecycle:
 * - PENDING:   no upload has been requested yet (default)
 * - UPLOADING: a presigned POST was issued for `pending_s3_object_key`; waiting for S3
 * - UPLOADED:  S3 confirmed the object exists (via the S3 event notification)
 */
export const UPLOAD_STATUSES = ['PENDING', 'UPLOADING', 'UPLOADED'] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

/**
 * Profile table schema
 * Optional public details about a user. Enforces a one-to-one relationship
 * with the user (||--|| in ERD).
 */
export interface ProfileTable {
  /** Unique profile identifier */
  profile_id: Generated<number>;
  /** Foreign key to the owning user (unique: one profile per user) */
  user_id: number;
  /** Short biography */
  bio: string | null;
  /** Free-text list of interests */
  interests: string | null;
  /** Expected graduation year */
  graduation_year: number | null;
  /** Academic major (e.g. 'Computer Science') */
  major: string | null;
  /** Degree level (e.g. 'Undergraduate', 'Graduate', 'Doctoral') */
  degree_level: string | null;
  /** Self-reported gender identity (private to owner) */
  gender_identity: string | null;
  /** Preferred contact method ('email' | 'phone' | 'social') */
  contact_preferred: string | null;
  /** Contact phone number (private to owner) */
  contact_phone: string | null;
  /** Contact social handle (private to owner) */
  contact_social_handle: string | null;
}

// ============================================================================
// Database Interface
// ============================================================================

/** Signed-out session tokens (stored as SHA-256 hashes) until they would have expired. */
export interface RevokedSessionTable {
  token_hash: string;
  expires_at: Date;
}

/**
 * Database schema definition for User entities using Kysely.
 * Supports both plural and singular table names for convenience and ERD alignment.
 */
export interface UserDatabase {
  // Plural table names (standard SQL convention)
  universities: UniversityTable;
  users: UserTable;
  profiles: ProfileTable;
  revoked_sessions: RevokedSessionTable;

  // Singular names (matching ERD entities; created as views)
  university: UniversityTable;
  profile: ProfileTable;
}

/** Convenience aliases for UserDatabase */
export type Database = UserDatabase;
export type DB = UserDatabase;

// ============================================================================
// Selectable / Insertable / Updateable Row Types
// ============================================================================

export type University = Selectable<UniversityTable>;
export type NewUniversity = Insertable<UniversityTable>;
export type UniversityUpdate = Updateable<UniversityTable>;

export type User = Selectable<UserTable>;
export type NewUser = Insertable<UserTable>;
export type UserUpdate = Updateable<UserTable>;

export type Profile = Selectable<ProfileTable>;
export type NewProfile = Insertable<ProfileTable>;
export type ProfileUpdate = Updateable<ProfileTable>;

/** A user without private authentication and acceptance fields. */
export type PublicUser = Omit<User, 'password_hash' | 'terms_version' | 'terms_accepted_at'>;

/** Joined User with optional Profile details */
export interface UserWithProfile extends PublicUser {
  profile?: Profile | null;
}

// ============================================================================
// Schema Migration & DDL Functions for PostgreSQL
// ============================================================================

/**
 * Migration up: creates PostgreSQL tables, constraints, indexes, and views for the User domain.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('revoked_sessions')
    .ifNotExists()
    .addColumn('token_hash', 'text', (col) => col.primaryKey())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .execute();

  await db.schema
    .createIndex('revoked_sessions_expires_at_idx')
    .ifNotExists()
    .on('revoked_sessions')
    .column('expires_at')
    .execute();

  // 0. Legacy schema upgrade: detect singular BASE TABLEs ('university', 'profile')
  await db.transaction().execute(async (trx) => {
    const existingBaseTables = await sql<{ table_name: string }>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = current_schema()
        AND table_type = 'BASE TABLE'
        AND table_name IN ('university', 'universities', 'profile', 'profiles')
    `.execute(trx);

    const baseSet = new Set(existingBaseTables.rows.map((r) => r.table_name));

    if (baseSet.has('university') && baseSet.has('universities')) {
      throw new Error(
        'Both legacy "university" and "universities" base tables exist. Resolve manually before migrating.'
      );
    }
    if (baseSet.has('profile') && baseSet.has('profiles')) {
      throw new Error(
        'Both legacy "profile" and "profiles" base tables exist. Resolve manually before migrating.'
      );
    }

    if (baseSet.has('university') && !baseSet.has('universities')) {
      await sql`ALTER TABLE university RENAME TO universities`.execute(trx);
      await sql`UPDATE universities SET city = 'Unknown' WHERE city IS NULL`.execute(trx);
      await sql`UPDATE universities SET state = 'NA' WHERE state IS NULL`.execute(trx);
      await sql`ALTER TABLE universities ALTER COLUMN city SET NOT NULL`.execute(trx);
      await sql`ALTER TABLE universities ALTER COLUMN state SET NOT NULL`.execute(trx);
    }

    if (baseSet.has('profile') && !baseSet.has('profiles')) {
      await sql`ALTER TABLE profile RENAME TO profiles`.execute(trx);
      await sql`
        DO $$ BEGIN
          ALTER TABLE profiles
            ADD CONSTRAINT chk_profile_valid_graduation_year
            CHECK (graduation_year IS NULL OR (graduation_year >= 1900 AND graduation_year <= 2200));
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
      `.execute(trx);
    }
  });

  // 1. Universities table
  await db.schema
    .createTable('universities')
    .ifNotExists()
    .addColumn('university_id', 'serial', (col) => col.primaryKey())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('email_domain', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('city', 'varchar(100)', (col) => col.notNull())
    .addColumn('state', 'varchar(50)', (col) => col.notNull())
    .execute();

  // 2. Users table
  // Enum type for profile picture upload status (CREATE TYPE has no IF NOT EXISTS)
  await sql`
    DO $$ BEGIN
      CREATE TYPE upload_status AS ENUM ('PENDING', 'UPLOADING', 'UPLOADED');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `.execute(db);

  await db.schema
    .createTable('users')
    .ifNotExists()
    .addColumn('user_id', 'serial', (col) => col.primaryKey())
    .addColumn('university_id', 'integer', (col) =>
      col
        .references('universities.university_id')
        .onDelete('restrict')
        .onUpdate('cascade')
        .notNull()
    )
    .addColumn('email', 'varchar(255)', (col) => col.notNull().unique())
    .addColumn('password_hash', 'text')
    .addColumn('display_name', 'varchar(100)', (col) => col.notNull())
    .addColumn('google_id', 'varchar(255)', (col) => col.unique())
    .addColumn('avatar_url', 'text')
    .addColumn('auth_provider', 'varchar(50)', (col) => col.defaultTo('local').notNull())
    .addColumn('s3_object_key', 'varchar(512)', (col) => col.unique())
    .addColumn('upload_status', sql`upload_status`, (col) =>
      col.defaultTo('PENDING').notNull()
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.defaultTo(sql`CURRENT_TIMESTAMP`).notNull()
    )
    .execute();

  // Added after the first release, so existing tables need it too
  await sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_s3_object_key VARCHAR(512) UNIQUE
  `.execute(db);
  await sql`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS terms_version TEXT,
      ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ
  `.execute(db);
  // Rows left mid-upload by the old scheme kept the unconfirmed key in s3_object_key
  await sql`
    UPDATE users SET pending_s3_object_key = s3_object_key, s3_object_key = NULL
    WHERE upload_status = 'UPLOADING' AND s3_object_key IS NOT NULL AND pending_s3_object_key IS NULL
  `.execute(db);

  // Index on users.university_id
  await db.schema
    .createIndex('idx_users_university_id')
    .ifNotExists()
    .on('users')
    .column('university_id')
    .execute();

  // 3. Profiles table
  await db.schema
    .createTable('profiles')
    .ifNotExists()
    .addColumn('profile_id', 'serial', (col) => col.primaryKey())
    .addColumn('user_id', 'integer', (col) =>
      col.references('users.user_id').onDelete('cascade').onUpdate('cascade').notNull()
    )
    .addColumn('bio', 'text')
    .addColumn('interests', 'text')
    .addColumn('graduation_year', 'integer')
    .addCheckConstraint(
      'chk_profile_valid_graduation_year',
      sql`graduation_year IS NULL OR (graduation_year >= 1900 AND graduation_year <= 2200)`
    )
    .execute();

  // Unique constraint for 1-to-1 relationship between User and Profile (||--||)
  await db.schema
    .createIndex('idx_profiles_user_unique')
    .ifNotExists()
    .on('profiles')
    .column('user_id')
    .unique()
    .execute();

  // Add extended profile columns idempotently for existing databases
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS major VARCHAR(150)`.execute(db);
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS degree_level VARCHAR(50)`.execute(db);
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender_identity VARCHAR(100)`.execute(db);
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_preferred VARCHAR(30)`.execute(db);
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30)`.execute(db);
  await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_social_handle VARCHAR(100)`.execute(db);

  // Views for compatibility with singular ERD entity names.
  // (No view for `user`: it is a reserved word in PostgreSQL.)
  await db.schema
    .createView('university')
    .orReplace()
    .as(db.selectFrom('universities').selectAll())
    .execute();

  await db.schema
    .createView('profile')
    .orReplace()
    .as(db.selectFrom('profiles').selectAll())
    .execute();

  // Seed UNC Charlotte domains idempotently
  await sql`
    INSERT INTO universities (name, email_domain, city, state)
    VALUES
      ('University of North Carolina at Charlotte', 'charlotte.edu', 'Charlotte', 'NC'),
      ('University of North Carolina at Charlotte (Alt)', 'uncc.edu', 'Charlotte', 'NC')
    ON CONFLICT (email_domain) DO NOTHING
  `.execute(db);
}

/**
 * Migration down: drops views and tables in reverse dependency order.
 */
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('revoked_sessions').ifExists().execute();

  // Drop views first
  await db.schema.dropView('profile').ifExists().execute();
  await db.schema.dropView('university').ifExists().execute();

  // Drop tables in reverse topological order (foreign keys cascade)
  await db.schema.dropTable('profiles').ifExists().cascade().execute();
  await db.schema.dropTable('users').ifExists().cascade().execute();
  await db.schema.dropTable('universities').ifExists().cascade().execute();
  await sql`DROP TYPE IF EXISTS upload_status`.execute(db);
}

/** Alias functions for schema creation and teardown */
export const createUserSchema = up;
export const dropUserSchema = down;

/** Kysely Migration object export */
export const userMigration: Migration = {
  up,
  down,
};

// ============================================================================
// Kysely Postgres Client Helper
// ============================================================================

/**
 * Creates and configures a Kysely instance connected to PostgreSQL for UserDatabase.
 *
 * @param config - PostgreSQL PoolConfig, connection string URI, or existing pg.Pool instance
 * @returns Fully typed Kysely<UserDatabase> instance
 *
 * @example
 * ```ts
 * const db = createUserDB({
 *   connectionString: process.env.USER_DATABASE_URL,
 * });
 *
 * const users = await db.selectFrom('users').select(['user_id', 'email']).execute();
 * ```
 */
export function createUserDB(config?: PoolConfig | string | Pool): Kysely<UserDatabase> {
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
    const connectionString = process.env.USER_DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'USER_DATABASE_URL is not set. Provide a connection string or set it in .env.'
      );
    }
    pool = new Pool({ connectionString, ssl });
  }

  // A dropped idle connection (database restart, network blip) arrives as a pool
  // 'error' event, which stops the process if nothing listens. The pool opens a
  // new connection on the next query.
  pool.on('error', (err) => {
    console.error('[user-db] Database connection lost:', err.message);
  });

  return new Kysely<UserDatabase>({
    dialect: new PostgresDialect({
      pool,
    }),
  });
}

// ============================================================================
// Query Helper Functions
// ============================================================================

/**
 * Retrieves a user by email, including the password hash.
 * Intended for login checks only: never return this row to the client.
 */
export async function getUserByEmail(
  db: Kysely<UserDatabase>,
  email: string
): Promise<User | undefined> {
  return await db
    .selectFrom('users')
    .selectAll()
    .where('email', '=', email.toLowerCase())
    .executeTakeFirst();
}

/**
 * Retrieves a user by user ID along with their profile (without the password hash).
 */
export async function getUserWithProfile(
  db: Kysely<UserDatabase>,
  userId: number
): Promise<UserWithProfile | undefined> {
  const user = await db
    .selectFrom('users')
    .select([
      'user_id',
      'university_id',
      'email',
      'display_name',
      'avatar_url',
      'google_id',
      'auth_provider',
      's3_object_key',
      'pending_s3_object_key',
      'upload_status',
      'created_at',
    ])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  if (!user) {
    return undefined;
  }

  const profile =
    (await db
      .selectFrom('profiles')
      .selectAll()
      .where('user_id', '=', user.user_id)
      .executeTakeFirst()) ?? null;

  return {
    ...user,
    profile,
  };
}

/**
 * Creates a user and an empty profile in a single transaction, so a user is
 * never left without its profile row. The email is stored lower-cased.
 * `user.password_hash` must already be hashed (bcrypt/argon2), or null for OAuth.
 */
export async function createUserWithProfile(
  db: Kysely<UserDatabase>,
  user: NewUser,
  profile: Omit<NewProfile, 'user_id'> = {
    bio: null,
    interests: null,
    graduation_year: null,
  }
): Promise<UserWithProfile> {
  return await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('users')
      .values({ ...user, email: user.email.toLowerCase() })
      .returning([
        'user_id',
        'university_id',
        'email',
        'display_name',
        'avatar_url',
        'google_id',
        'auth_provider',
        's3_object_key',
        'pending_s3_object_key',
        'upload_status',
        'created_at',
      ])
      .executeTakeFirstOrThrow();

    const createdProfile = await trx
      .insertInto('profiles')
      .values({ ...profile, user_id: created.user_id })
      .returningAll()
      .executeTakeFirstOrThrow();

    return { ...created, profile: createdProfile };
  });
}

/**
 * Retrieves a user by their Google subject ID (sub).
 */
export async function getUserByGoogleId(
  db: Kysely<UserDatabase>,
  googleId: string
): Promise<User | undefined> {
  return await db
    .selectFrom('users')
    .selectAll()
    .where('google_id', '=', googleId)
    .executeTakeFirst();
}

/**
 * Returns a Map of user_id → display_name for the given set of user IDs.
 * Missing users are simply absent from the map (no error thrown).
 */
export async function getDisplayNamesByIds(
  db: Kysely<UserDatabase>,
  userIds: number[]
): Promise<Map<number, string>> {
  if (userIds.length === 0) return new Map();

  const rows = await db
    .selectFrom('users')
    .select(['user_id', 'display_name'])
    .where('user_id', 'in', userIds)
    .execute();

  return new Map(rows.map((r) => [r.user_id, r.display_name]));
}

export interface PublicProfileSummary {
  user_id: number;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  interests: string | null;
  graduation_year: number | null;
}

/**
 * Returns a Map of user_id -> public user/profile fields (omits email and password_hash).
 */
export async function getPublicProfilesByIds(
  db: Kysely<UserDatabase>,
  userIds: number[]
): Promise<Map<number, PublicProfileSummary>> {
  if (userIds.length === 0) return new Map();

  const rows = await db
    .selectFrom('users')
    .leftJoin('profiles', 'profiles.user_id', 'users.user_id')
    .select([
      'users.user_id as user_id',
      'users.display_name as display_name',
      'users.avatar_url as avatar_url',
      'profiles.bio as bio',
      'profiles.interests as interests',
      'profiles.graduation_year as graduation_year',
    ])
    .where('users.user_id', 'in', userIds)
    .execute();

  return new Map(
    rows.map((r) => [
      r.user_id,
      {
        user_id: r.user_id,
        display_name: r.display_name,
        avatar_url: r.avatar_url ?? null,
        bio: r.bio ?? null,
        interests: r.interests ?? null,
        graduation_year: r.graduation_year ?? null,
      },
    ])
  );
}

/**
 * Updates optional public profile fields (bio, interests, graduation_year) for an existing user.
 */
export async function upsertUserProfileFields(
  db: Kysely<UserDatabase>,
  userId: number,
  fields: {
    bio?: string | null;
    interests?: string | null;
    graduation_year?: number | null;
  }
): Promise<void> {
  await db
    .insertInto('profiles')
    .values({
      user_id: userId,
      bio: fields.bio ?? null,
      interests: fields.interests ?? null,
      graduation_year: fields.graduation_year ?? null,
    })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet((eb) => ({
        bio: fields.bio !== undefined ? fields.bio : eb.ref('excluded.bio'),
        interests: fields.interests !== undefined ? fields.interests : eb.ref('excluded.interests'),
        graduation_year:
          fields.graduation_year !== undefined
            ? fields.graduation_year
            : eb.ref('excluded.graduation_year'),
      }))
    )
    .execute();
}

export class GoogleAccountConflictError extends Error {
  constructor() {
    super('This email is already linked to a different Google account.');
    this.name = 'GoogleAccountConflictError';
  }
}

/** Finds a user by Google ID, links an unlinked email match, or creates a user. */
export async function findOrCreateGoogleUser(
  db: Kysely<UserDatabase>,
  userInfo: {
    googleId: string;
    email: string;
    displayName: string;
    avatarUrl?: string | null;
    acceptedTermsVersion?: unknown;
  }
): Promise<UserWithProfile> {
  const normalizedEmail = userInfo.email.toLowerCase();

  // 1. Try finding by google_id
  let existingUser = await getUserByGoogleId(db, userInfo.googleId);

  // 2. If not found, try finding by email (account linking)
  if (!existingUser) {
    existingUser = await getUserByEmail(db, normalizedEmail);
    if (existingUser && existingUser.google_id !== userInfo.googleId) {
      if (existingUser.google_id != null) throw new GoogleAccountConflictError();

      const linked = await db
        .updateTable('users')
        .set({
          google_id: userInfo.googleId,
          avatar_url: userInfo.avatarUrl ?? existingUser.avatar_url,
          display_name: existingUser.display_name || userInfo.displayName,
        })
        .where('user_id', '=', existingUser.user_id)
        .where('google_id', 'is', null)
        .returning('google_id')
        .executeTakeFirst();

      if (!linked) {
        // Another sign-in linked this row first. Only the same subject may continue.
        const current = await getUserByGoogleId(db, userInfo.googleId);
        if (current?.user_id !== existingUser.user_id) throw new GoogleAccountConflictError();
      }
    }
  }

  if (existingUser) {
    const userWithProfile = await getUserWithProfile(db, existingUser.user_id);
    if (userWithProfile) return userWithProfile;
  }

  // Only new accounts need acceptance. Store it in the same insert as the account.
  const termsAcceptance = newAccountTermsAcceptance(userInfo.acceptedTermsVersion);

  // 3. User does not exist yet: find or default university
  const domain = normalizedEmail.split('@')[1];
  const university = await db
    .selectFrom('universities')
    .selectAll()
    .where('email_domain', '=', domain)
    .executeTakeFirst();

  let universityId: number;
  if (university) {
    universityId = university.university_id;
  } else {
    // Fallback: look up or create UNC Charlotte
    const uncc = await db
      .selectFrom('universities')
      .selectAll()
      .where('email_domain', 'in', ['charlotte.edu', 'uncc.edu'])
      .executeTakeFirst();
    if (uncc) {
      universityId = uncc.university_id;
    } else {
      const inserted = await db
        .insertInto('universities')
        .values({
          name: 'University of North Carolina at Charlotte',
          email_domain: domain || 'charlotte.edu',
          city: 'Charlotte',
          state: 'NC',
        })
        .returning('university_id')
        .executeTakeFirstOrThrow();
      universityId = inserted.university_id;
    }
  }

  // 4. Create new user and profile
  return await createUserWithProfile(
    db,
    {
      university_id: universityId,
      email: normalizedEmail,
      password_hash: null,
      display_name: userInfo.displayName,
      google_id: userInfo.googleId,
      avatar_url: userInfo.avatarUrl ?? null,
      auth_provider: 'google',
      ...termsAcceptance,
    },
    {
      bio: null,
      interests: null,
      graduation_year: null,
    }
  );
}

// ============================================================================
// Profile Picture (S3) Helpers
// ============================================================================

/** The profile picture columns of a user row */
export type ProfilePictureState = Pick<
  User,
  'user_id' | 's3_object_key' | 'pending_s3_object_key' | 'upload_status'
>;

/** Reads a user's profile picture key and upload status. */
export async function getProfilePictureState(
  db: Kysely<UserDatabase>,
  userId: number
): Promise<ProfilePictureState | undefined> {
  return await db
    .selectFrom('users')
    .select(['user_id', 's3_object_key', 'pending_s3_object_key', 'upload_status'])
    .where('user_id', '=', userId)
    .executeTakeFirst();
}

/**
 * Records `newKey` as the upload in progress. The confirmed picture is left
 * alone until the new one is verified. Returns the abandoned pending key, if
 * any, so the caller can delete it; undefined if the user doesn't exist.
 */
export async function beginProfilePictureUpload(
  db: Kysely<UserDatabase>,
  userId: number,
  newKey: string
): Promise<{ abandonedKey: string | null } | undefined> {
  return await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('users')
      .select('pending_s3_object_key')
      .where('user_id', '=', userId)
      .forUpdate()
      .executeTakeFirst();

    if (!current) {
      return undefined;
    }

    await trx
      .updateTable('users')
      .set({ pending_s3_object_key: newKey, upload_status: 'UPLOADING' })
      .where('user_id', '=', userId)
      .execute();

    return { abandonedKey: current.pending_s3_object_key };
  });
}

/** The user whose confirmed or pending picture is `key`, if any. */
export async function findProfilePictureOwner(
  db: Kysely<UserDatabase>,
  key: string
): Promise<ProfilePictureState | undefined> {
  return await db
    .selectFrom('users')
    .select(['user_id', 's3_object_key', 'pending_s3_object_key', 'upload_status'])
    .where((eb) => eb.or([eb('s3_object_key', '=', key), eb('pending_s3_object_key', '=', key)]))
    .executeTakeFirst();
}

/**
 * Promotes a verified upload to be the user's picture and returns the key it
 * replaced, so the caller can delete it. Idempotent: S3 may deliver the same
 * event more than once. Returns undefined when no user owns `key` (for example
 * an upload that has since been superseded).
 */
export async function markProfilePictureUploaded(
  db: Kysely<UserDatabase>,
  key: string
): Promise<{ user_id: number; replacedKey: string | null } | undefined> {
  return await db.transaction().execute(async (trx) => {
    const owner = await trx
      .selectFrom('users')
      .select(['user_id', 's3_object_key', 'pending_s3_object_key'])
      .where((eb) => eb.or([eb('s3_object_key', '=', key), eb('pending_s3_object_key', '=', key)]))
      .forUpdate()
      .executeTakeFirst();

    if (!owner) {
      return undefined;
    }
    if (owner.pending_s3_object_key !== key) {
      return { user_id: owner.user_id, replacedKey: null }; // already promoted
    }

    await trx
      .updateTable('users')
      .set({ s3_object_key: key, pending_s3_object_key: null, upload_status: 'UPLOADED' })
      .where('user_id', '=', owner.user_id)
      .execute();

    return { user_id: owner.user_id, replacedKey: owner.s3_object_key };
  });
}

/**
 * Forgets `key` after it failed verification. A pending upload that fails
 * leaves the previous picture in place.
 */
export async function discardProfilePictureKey(
  db: Kysely<UserDatabase>,
  key: string
): Promise<void> {
  await db
    .updateTable('users')
    .set({
      pending_s3_object_key: null,
      upload_status: sql<UploadStatus>`(CASE WHEN s3_object_key IS NULL THEN 'PENDING' ELSE 'UPLOADED' END)::upload_status`,
    })
    .where('pending_s3_object_key', '=', key)
    .execute();

  await db
    .updateTable('users')
    .set({
      s3_object_key: null,
      upload_status: sql<UploadStatus>`(CASE WHEN pending_s3_object_key IS NULL THEN 'PENDING' ELSE 'UPLOADING' END)::upload_status`,
    })
    .where('s3_object_key', '=', key)
    .execute();
}

/**
 * Removes the user's uploaded picture, so their Google avatar shows again.
 * Also drops an upload still in progress, so it can't replace the reset
 * afterwards. Returns the keys it removed, so the caller can delete them from
 * S3; undefined if the user doesn't exist.
 */
export async function clearProfilePicture(
  db: Kysely<UserDatabase>,
  userId: number
): Promise<{ removedKeys: string[] } | undefined> {
  return await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('users')
      .select(['s3_object_key', 'pending_s3_object_key'])
      .where('user_id', '=', userId)
      .forUpdate()
      .executeTakeFirst();

    if (!current) {
      return undefined;
    }

    await trx
      .updateTable('users')
      .set({ s3_object_key: null, pending_s3_object_key: null, upload_status: 'PENDING' })
      .where('user_id', '=', userId)
      .execute();

    const removedKeys = [current.s3_object_key, current.pending_s3_object_key].filter(
      (key): key is string => Boolean(key)
    );
    return { removedKeys };
  });
}

/**
 * Exports the owner's account and profile data without sensitive auth secrets
 * (omits password_hash, google_id, and internal S3 keys).
 */
export async function exportUserAccountData(
  db: Kysely<UserDatabase>,
  userId: number
): Promise<{
  account: Omit<PublicUser, 'google_id' | 's3_object_key' | 'pending_s3_object_key'>;
  profile: Profile | null;
} | undefined> {
  const user = await db
    .selectFrom('users')
    .select([
      'user_id',
      'university_id',
      'email',
      'display_name',
      'avatar_url',
      'auth_provider',
      'upload_status',
      'created_at',
    ])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  if (!user) return undefined;

  const profile =
    (await db
      .selectFrom('profiles')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirst()) ?? null;

  return { account: user, profile };
}

/**
 * Deletes a user account (cascading to profiles) in a transaction and returns
 * any S3 object keys that were associated with the account.
 */
export async function deleteUserAccount(
  db: Kysely<UserDatabase>,
  userId: number,
  beforeDelete?: (transaction: Kysely<UserDatabase>) => Promise<void>
): Promise<{ deleted: boolean; s3Keys: string[] }> {
  return await db.transaction().execute(async (trx) => {
    const existing = await trx
      .selectFrom('users')
      .select(['user_id', 's3_object_key', 'pending_s3_object_key'])
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!existing) {
      return { deleted: false, s3Keys: [] };
    }

    const s3Keys = [existing.s3_object_key, existing.pending_s3_object_key].filter(
      (k): k is string => typeof k === 'string' && k.length > 0
    );

    await beforeDelete?.(trx);
    await trx.deleteFrom('users').where('user_id', '=', userId).executeTakeFirst();
    return { deleted: true, s3Keys };
  });
}
