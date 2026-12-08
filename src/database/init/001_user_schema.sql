CREATE TABLE IF NOT EXISTS universities (
  university_id SERIAL PRIMARY KEY,
  name          VARCHAR(255) NOT NULL,
  email_domain  VARCHAR(255) NOT NULL UNIQUE,
  city          VARCHAR(100) NOT NULL,
  state         VARCHAR(50) NOT NULL
);

DO $$ BEGIN
  CREATE TYPE upload_status AS ENUM ('PENDING', 'UPLOADING', 'UPLOADED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  user_id       SERIAL PRIMARY KEY,
  university_id INTEGER NOT NULL REFERENCES universities(university_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT,
  display_name  VARCHAR(100) NOT NULL,
  google_id     VARCHAR(255) UNIQUE,
  avatar_url    TEXT,
  auth_provider VARCHAR(50) NOT NULL DEFAULT 'local',
  terms_version TEXT,
  terms_accepted_at TIMESTAMPTZ,
  s3_object_key VARCHAR(512) UNIQUE,
  upload_status upload_status NOT NULL DEFAULT 'PENDING',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Upload in progress; replaces s3_object_key once verified
ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_s3_object_key VARCHAR(512) UNIQUE;

CREATE INDEX IF NOT EXISTS idx_users_university_id ON users (university_id);

CREATE TABLE IF NOT EXISTS profiles (
  profile_id            SERIAL PRIMARY KEY,
  user_id               INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  bio                   TEXT,
  interests             TEXT,
  graduation_year       INTEGER,
  major                 VARCHAR(150),
  degree_level          VARCHAR(50),
  gender_identity       VARCHAR(100),
  contact_preferred     VARCHAR(30),
  contact_phone         VARCHAR(30),
  contact_social_handle VARCHAR(100),
  CONSTRAINT chk_profile_valid_graduation_year
    CHECK (graduation_year IS NULL OR (graduation_year >= 1900 AND graduation_year <= 2200))
);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS major VARCHAR(150);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS degree_level VARCHAR(50);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender_identity VARCHAR(100);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_preferred VARCHAR(30);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS contact_social_handle VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_user_unique ON profiles (user_id);

-- Singular views matching ERD entity names
CREATE OR REPLACE VIEW university AS SELECT * FROM universities;
CREATE OR REPLACE VIEW profile    AS SELECT * FROM profiles;

-- Seed UNC Charlotte domains
INSERT INTO universities (name, email_domain, city, state)
VALUES
  ('University of North Carolina at Charlotte', 'charlotte.edu', 'Charlotte', 'NC'),
  ('University of North Carolina at Charlotte (Alt)', 'uncc.edu', 'Charlotte', 'NC')
ON CONFLICT (email_domain) DO NOTHING;
