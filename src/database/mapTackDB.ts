//comment change to the github account issue. previously was using a different account and now using the correct one.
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

// ============================================================================
// Table Schema Interfaces (as described in UniVerse/docs/ERD.md)
// ============================================================================

/**
 * Universities table schema
 * Represents institutions associated with housing, food places, and students.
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
 * Housing table schema
 * Represents student housing, dorms, or off-campus apartments.
 */
export interface HousingTable {
  /** Unique housing identifier */
  housing_id: Generated<number>;
  /** University foreign key association */
  university_id: number | null;
  /** Stable string identifier used by frontend map pins and reviews (e.g. 'h-gold-1') */
  external_id: string | null;
  /** Name of the housing facility / complex */
  name: string;
  /** Physical street address */
  address: string;
  /** Estimated or base monthly rent in USD */
  monthly_rent: number | null;
  /** Safety / crime index score */
  crime_score: number | null;
  /** Noise level score */
  noise_score: number | null;
  /** Partner tier ('Gold Standard', 'Green Standard', 'Standard') */
  tier: string | null;
  /** Whether the property is walkable to campus */
  walkable: boolean | null;
  /** Summary description */
  summary: string | null;
  /** Property type label */
  property_type: string | null;
  /** Available floor plans */
  floor_plans: string | null;
  /** Display rent range string */
  estimated_rent: string | null;
  /** Commute description */
  commute_info: string | null;
  /** Lease structure */
  lease_type: string | null;
  /** JSON array of amenity labels */
  amenities: string[] | null;
}

/**
 * Food Places table schema
 * Represents dining halls, restaurants, and cafes near or on campus.
 */
export interface FoodPlaceTable {
  /** Unique food place identifier */
  food_place_id: Generated<number>;
  /** University foreign key association */
  university_id: number | null;
  /** Stable string identifier used by frontend map pins and reviews (e.g. 'hub-1', 'f-1') */
  external_id: string | null;
  /** Name of the eatery */
  name: string;
  /** Place category ('hub' | 'food') */
  category: string | null;
  /** Cuisine or eatery category (e.g. 'Dining Hall', 'Cafe', 'Fast Food') */
  type: string;
  /** Street address */
  address: string;
  /** Price tier (e.g. '$', '$$') */
  price: string | null;
  /** Hub description */
  description: string | null;
  /** JSON array of tenant spots for food hubs */
  tenants: Array<{ name: string; cuisine: string; price?: string }> | null;
}

/**
 * Map Tack table schema
 * Represents geographical map pins associated with either a Housing location or Food Place.
 * Enforces a one-to-one relationship with the pinned entity (|o--o| in ERD).
 */
export interface MapTackTable {
  /** Unique map pin identifier */
  tack_id: Generated<number>;
  /** Foreign key to Housing (nullable if pinning a food place) */
  housing_id: number | null;
  /** Foreign key to Food Place (nullable if pinning housing) */
  food_place_id: number | null;
  /** Latitude coordinate (-90 to 90) */
  latitude: number;
  /** Longitude coordinate (-180 to 180) */
  longitude: number;
  /** Distance from campus center in miles */
  distance_miles: number | null;
}

// ============================================================================
// Database Interface
// ============================================================================

/**
 * Database schema definition for Map Tack entities using Kysely.
 * Supports both plural and singular table names for convenience and ERD alignment.
 */
export interface MapTackDatabase {
  // Plural table names (standard SQL convention)
  universities: UniversityTable;
  housing: HousingTable;
  housings: HousingTable;
  food_places: FoodPlaceTable;
  map_tacks: MapTackTable;

  // Singular table names (matching ERD entities)
  university: UniversityTable;
  food_place: FoodPlaceTable;
  map_tack: MapTackTable;
}

/** Convenience aliases for MapTackDatabase */
export type Database = MapTackDatabase;
export type DB = MapTackDatabase;

// ============================================================================
// Selectable / Insertable / Updateable Row Types
// ============================================================================

export type University = Selectable<UniversityTable>;
export type NewUniversity = Insertable<UniversityTable>;
export type UniversityUpdate = Updateable<UniversityTable>;

export type Housing = Selectable<HousingTable>;
export type NewHousing = Insertable<HousingTable>;
export type HousingUpdate = Updateable<HousingTable>;

export type FoodPlace = Selectable<FoodPlaceTable>;
export type NewFoodPlace = Insertable<FoodPlaceTable>;
export type FoodPlaceUpdate = Updateable<FoodPlaceTable>;

export type MapTack = Selectable<MapTackTable>;
export type NewMapTack = Insertable<MapTackTable>;
export type MapTackUpdate = Updateable<MapTackTable>;

/** Joined Map Tack with optional Housing and FoodPlace entity details */
export interface MapTackWithDetails extends MapTack {
  housing?: Housing | null;
  food_place?: FoodPlace | null;
}

// ============================================================================
// Schema Migration & DDL Functions for PostgreSQL
// ============================================================================

/**
 * Migration up: creates PostgreSQL tables, constraints, indexes, and views for Map Tack domain.
 */
export async function up(db: Kysely<any>): Promise<void> {
  // 1. Universities table (if not already created)
  await db.schema
    .createTable('universities')
    .ifNotExists()
    .addColumn('university_id', 'serial', (col) => col.primaryKey())
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('email_domain', 'varchar(255)', (col) => col.notNull())
    .addColumn('city', 'varchar(100)', (col) => col.notNull())
    .addColumn('state', 'varchar(50)', (col) => col.notNull())
    .execute();

  // 2. Housing table
  await db.schema
    .createTable('housing')
    .ifNotExists()
    .addColumn('housing_id', 'serial', (col) => col.primaryKey())
    .addColumn('university_id', 'integer', (col) =>
      col.references('universities.university_id').onDelete('set null').onUpdate('cascade')
    )
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('address', 'varchar(255)', (col) => col.notNull())
    .addColumn('monthly_rent', 'integer')
    .addColumn('crime_score', 'real')
    .addColumn('noise_score', 'real')
    .execute();

  // Index on housing.university_id
  await db.schema
    .createIndex('idx_housing_university_id')
    .ifNotExists()
    .on('housing')
    .column('university_id')
    .execute();

  // 3. Food Places table
  await db.schema
    .createTable('food_places')
    .ifNotExists()
    .addColumn('food_place_id', 'serial', (col) => col.primaryKey())
    .addColumn('university_id', 'integer', (col) =>
      col.references('universities.university_id').onDelete('set null').onUpdate('cascade')
    )
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('type', 'varchar(100)', (col) => col.notNull())
    .addColumn('address', 'varchar(255)', (col) => col.notNull())
    .execute();

  // Index on food_places.university_id
  await db.schema
    .createIndex('idx_food_places_university_id')
    .ifNotExists()
    .on('food_places')
    .column('university_id')
    .execute();

  // 4. Map Tacks table
  await db.schema
    .createTable('map_tacks')
    .ifNotExists()
    .addColumn('tack_id', 'serial', (col) => col.primaryKey())
    .addColumn('housing_id', 'integer', (col) =>
      col.references('housing.housing_id').onDelete('cascade').onUpdate('cascade')
    )
    .addColumn('food_place_id', 'integer', (col) =>
      col.references('food_places.food_place_id').onDelete('cascade').onUpdate('cascade')
    )
    .addColumn('latitude', 'double precision', (col) => col.notNull())
    .addColumn('longitude', 'double precision', (col) => col.notNull())
    .addCheckConstraint(
      'chk_map_tack_single_target',
      sql`NOT (housing_id IS NOT NULL AND food_place_id IS NOT NULL)`
    )
    .addCheckConstraint(
      'chk_map_tack_valid_latitude',
      sql`latitude >= -90.0 AND latitude <= 90.0`
    )
    .addCheckConstraint(
      'chk_map_tack_valid_longitude',
      sql`longitude >= -180.0 AND longitude <= 180.0`
    )
    .execute();

  // Unique constraint for 1-to-1 relationship between Housing and Map Tack (|o--o|)
  await db.schema
    .createIndex('idx_map_tacks_housing_unique')
    .ifNotExists()
    .on('map_tacks')
    .column('housing_id')
    .unique()
    .execute();

  // Unique constraint for 1-to-1 relationship between Food Place and Map Tack (|o--o|)
  await db.schema
    .createIndex('idx_map_tacks_food_place_unique')
    .ifNotExists()
    .on('map_tacks')
    .column('food_place_id')
    .unique()
    .execute();

  // Spatial coordinates index
  await db.schema
    .createIndex('idx_map_tacks_coordinates')
    .ifNotExists()
    .on('map_tacks')
    .columns(['latitude', 'longitude'])
    .execute();

  // Extend existing tables idempotently with rich map explorer metadata
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS external_id varchar(64)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS tier varchar(50)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS walkable boolean`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS summary text`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS property_type varchar(150)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS floor_plans varchar(150)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS estimated_rent varchar(100)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS commute_info text`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS lease_type varchar(150)`.execute(db);
  await sql`ALTER TABLE housing ADD COLUMN IF NOT EXISTS amenities jsonb`.execute(db);
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_housing_external_id_unique ON housing (external_id) WHERE external_id IS NOT NULL`.execute(db);

  await sql`ALTER TABLE food_places ADD COLUMN IF NOT EXISTS external_id varchar(64)`.execute(db);
  await sql`ALTER TABLE food_places ADD COLUMN IF NOT EXISTS category varchar(32)`.execute(db);
  await sql`ALTER TABLE food_places ADD COLUMN IF NOT EXISTS price varchar(50)`.execute(db);
  await sql`ALTER TABLE food_places ADD COLUMN IF NOT EXISTS description text`.execute(db);
  await sql`ALTER TABLE food_places ADD COLUMN IF NOT EXISTS tenants jsonb`.execute(db);
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_food_places_external_id_unique ON food_places (external_id) WHERE external_id IS NOT NULL`.execute(db);

  await sql`ALTER TABLE map_tacks ADD COLUMN IF NOT EXISTS distance_miles double precision`.execute(db);

  // Views for compatibility with singular table names and plural alias
  await db.schema
    .createView('university')
    .orReplace()
    .as(db.selectFrom('universities').selectAll())
    .execute();

  await db.schema
    .createView('housings')
    .orReplace()
    .as(db.selectFrom('housing').selectAll())
    .execute();

  await db.schema
    .createView('food_place')
    .orReplace()
    .as(db.selectFrom('food_places').selectAll())
    .execute();

  await db.schema
    .createView('map_tack')
    .orReplace()
    .as(db.selectFrom('map_tacks').selectAll())
    .execute();
}


/**
 * Migration down: drops views and tables in reverse dependency order.
 */
export async function down(db: Kysely<any>): Promise<void> {
  // Drop views first
  await db.schema.dropView('map_tack').ifExists().execute();
  await db.schema.dropView('food_place').ifExists().execute();
  await db.schema.dropView('housings').ifExists().execute();
  await db.schema.dropView('university').ifExists().execute();

  // Drop tables in reverse topological order (foreign keys cascade)
  await db.schema.dropTable('map_tacks').ifExists().cascade().execute();
  await db.schema.dropTable('food_places').ifExists().cascade().execute();
  await db.schema.dropTable('housing').ifExists().cascade().execute();
  await db.schema.dropTable('universities').ifExists().cascade().execute();
}

/** Alias functions for schema creation and teardown */
export const createMapTackSchema = up;
export const dropMapTackSchema = down;

/** Kysely Migration object export */
export const mapTackMigration: Migration = {
  up,
  down,
};

// ============================================================================
// Kysely Postgres Client Helper
// ============================================================================

/**
 * Creates and configures a Kysely instance connected to PostgreSQL for MapTackDatabase.
 *
 * @param config - PostgreSQL PoolConfig, connection string URI, or existing pg.Pool instance
 * @returns Fully typed Kysely<MapTackDatabase> instance
 *
 * @example
 * ```ts
 * const db = createMapTackDB({
 *   connectionString: process.env.DATABASE_URL,
 * });
 *
 * const tacks = await db.selectFrom('map_tacks').selectAll().execute();
 * ```
 */
export function createMapTackDB(config?: PoolConfig | string | Pool): Kysely<MapTackDatabase> {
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
    const connectionString = process.env.MAP_TACK_DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'MAP_TACK_DATABASE_URL is not set. Provide a connection string or set it in .env.'
      );
    }
    pool = new Pool({ connectionString, ssl });
  }

  return new Kysely<MapTackDatabase>({
    dialect: new PostgresDialect({
      pool,
    }),
  });
}

// ============================================================================
// Query Helper Functions
// ============================================================================

/**
 * Retrieves all map tacks with optional filtering by coordinates bounding box.
 */
export async function getMapTacksInBounds(
  db: Kysely<MapTackDatabase>,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number }
): Promise<MapTack[]> {
  return await db
    .selectFrom('map_tacks')
    .selectAll()
    .where('latitude', '>=', bounds.minLat)
    .where('latitude', '<=', bounds.maxLat)
    .where('longitude', '>=', bounds.minLng)
    .where('longitude', '<=', bounds.maxLng)
    .execute();
}

/**
 * Retrieves a map tack by tack ID along with its pinned entity (housing or food place).
 */
export async function getMapTackWithDetails(
  db: Kysely<MapTackDatabase>,
  tackId: number
): Promise<MapTackWithDetails | undefined> {
  const tack = await db
    .selectFrom('map_tacks')
    .selectAll()
    .where('tack_id', '=', tackId)
    .executeTakeFirst();

  if (!tack) {
    return undefined;
  }

  let housing: Housing | null = null;
  let foodPlace: FoodPlace | null = null;

  if (tack.housing_id !== null) {
    housing =
      (await db
        .selectFrom('housing')
        .selectAll()
        .where('housing_id', '=', tack.housing_id)
        .executeTakeFirst()) ?? null;
  }

  if (tack.food_place_id !== null) {
    foodPlace =
      (await db
        .selectFrom('food_places')
        .selectAll()
        .where('food_place_id', '=', tack.food_place_id)
        .executeTakeFirst()) ?? null;
  }

  return {
    ...tack,
    housing,
    food_place: foodPlace,
  };
}

export interface MapPlaceRecord {
  tack_id: number;
  id: string;
  category: 'housing' | 'hub' | 'food';
  name: string;
  lat: number;
  lng: number;
  distanceMiles: number;
  address: string;
  tier?: string;
  walkable?: boolean;
  summary?: string;
  propertyType?: string;
  floorPlans?: string;
  estimatedRent?: string;
  commuteInfo?: string;
  leaseType?: string;
  amenities?: string[];
  description?: string;
  tenants?: Array<{ name: string; cuisine: string; price?: string }>;
  cuisine?: string;
  price?: string;
}

/**
 * Retrieves all map tacks joined with their housing or food place details,
 * formatted for the Map Explorer API.
 */
export async function getAllMapPlaces(db: Kysely<MapTackDatabase>): Promise<MapPlaceRecord[]> {
  const rows = await db
    .selectFrom('map_tacks')
    .leftJoin('housing', 'housing.housing_id', 'map_tacks.housing_id')
    .leftJoin('food_places', 'food_places.food_place_id', 'map_tacks.food_place_id')
    .select([
      'map_tacks.tack_id as tack_id',
      'map_tacks.housing_id as tack_housing_id',
      'map_tacks.food_place_id as tack_food_place_id',
      'map_tacks.latitude as latitude',
      'map_tacks.longitude as longitude',
      'map_tacks.distance_miles as distance_miles',
      'housing.external_id as h_external_id',
      'housing.name as h_name',
      'housing.address as h_address',
      'housing.monthly_rent as h_monthly_rent',
      'housing.tier as h_tier',
      'housing.walkable as h_walkable',
      'housing.summary as h_summary',
      'housing.property_type as h_property_type',
      'housing.floor_plans as h_floor_plans',
      'housing.estimated_rent as h_estimated_rent',
      'housing.commute_info as h_commute_info',
      'housing.lease_type as h_lease_type',
      'housing.amenities as h_amenities',
      'food_places.external_id as f_external_id',
      'food_places.name as f_name',
      'food_places.category as f_category',
      'food_places.type as f_type',
      'food_places.address as f_address',
      'food_places.price as f_price',
      'food_places.description as f_description',
      'food_places.tenants as f_tenants',
    ])
    .orderBy('map_tacks.distance_miles', 'asc')
    .orderBy('map_tacks.tack_id', 'asc')
    .execute();

  const places: MapPlaceRecord[] = [];
  for (const row of rows) {
    if (row.tack_housing_id !== null && row.h_name) {
      places.push({
        tack_id: row.tack_id,
        id: row.h_external_id || `housing-${row.tack_housing_id}`,
        category: 'housing',
        name: row.h_name,
        lat: row.latitude,
        lng: row.longitude,
        distanceMiles: row.distance_miles ?? 0,
        address: row.h_address ?? '',
        tier: row.h_tier ?? 'Standard',
        walkable: row.h_walkable ?? false,
        summary: row.h_summary ?? '',
        propertyType: row.h_property_type ?? '',
        floorPlans: row.h_floor_plans ?? '',
        estimatedRent:
          row.h_estimated_rent ??
          (row.h_monthly_rent != null ? `$${row.h_monthly_rent} / mo` : ''),
        commuteInfo: row.h_commute_info ?? '',
        leaseType: row.h_lease_type ?? '',
        amenities: Array.isArray(row.h_amenities) ? row.h_amenities : [],
      });
    } else if (row.tack_food_place_id !== null && row.f_name) {
      const cat = row.f_category === 'hub' ? 'hub' : 'food';
      if (cat === 'hub') {
        places.push({
          tack_id: row.tack_id,
          id: row.f_external_id || `hub-${row.tack_food_place_id}`,
          category: 'hub',
          name: row.f_name,
          lat: row.latitude,
          lng: row.longitude,
          distanceMiles: row.distance_miles ?? 0,
          address: row.f_address ?? '',
          description: row.f_description ?? '',
          tenants: Array.isArray(row.f_tenants) ? row.f_tenants : [],
        });
      } else {
        places.push({
          tack_id: row.tack_id,
          id: row.f_external_id || `food-${row.tack_food_place_id}`,
          category: 'food',
          name: row.f_name,
          lat: row.latitude,
          lng: row.longitude,
          distanceMiles: row.distance_miles ?? 0,
          address: row.f_address ?? '',
          cuisine: row.f_type ?? '',
          price: row.f_price ?? undefined,
        });
      }
    }
  }
  return places;
}

