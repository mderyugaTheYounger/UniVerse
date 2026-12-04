-- ============================================================================
-- Roommate DB Init: 003_roommate_schema.sql
-- Database: roommate_db (port 5435)
-- Tables: roommate_preferences, saved_roommates, roommate_requests
-- ============================================================================

-- One roommate preference profile per student (USER ||--o| ROOMMATE_PREFERENCE)
CREATE TABLE IF NOT EXISTS roommate_preferences (
  preference_id      SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL UNIQUE,
  is_seeking         BOOLEAN NOT NULL DEFAULT FALSE,
  budget_max         INTEGER CHECK (budget_max IS NULL OR budget_max >= 0),
  sleep_schedule     VARCHAR(50) CHECK (sleep_schedule IS NULL OR sleep_schedule IN ('early_bird', 'night_owl', 'flexible')),
  cleanliness        VARCHAR(50) CHECK (cleanliness IS NULL OR cleanliness IN ('neat', 'moderate', 'relaxed')),
  pets_ok            BOOLEAN NOT NULL DEFAULT FALSE,
  smoking_ok         BOOLEAN NOT NULL DEFAULT FALSE,
  pet_policy         VARCHAR(30),
  smoking_policy     VARCHAR(30),
  study_habit        VARCHAR(50),
  social_habit       VARCHAR(50),
  overnight_guests   VARCHAR(50),
  move_in_term       VARCHAR(50),
  housing_preference VARCHAR(255),
  preferred_areas    JSONB NOT NULL DEFAULT '[]'::jsonb,
  amenities          JSONB NOT NULL DEFAULT '[]'::jsonb,
  major              VARCHAR(150),
  degree_level       VARCHAR(50),
  graduation_year    INTEGER,
  bio                TEXT,
  interests          TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_roommate_preferences_seeking    ON roommate_preferences (is_seeking);
CREATE INDEX IF NOT EXISTS idx_roommate_preferences_budget_max ON roommate_preferences (budget_max);
CREATE INDEX IF NOT EXISTS idx_roommate_preferences_sleep      ON roommate_preferences (sleep_schedule);
CREATE INDEX IF NOT EXISTS idx_roommate_preferences_clean      ON roommate_preferences (cleanliness);

CREATE OR REPLACE VIEW roommate_preference AS
SELECT * FROM roommate_preferences;

-- Bookmarked / saved roommate candidates per student
CREATE TABLE IF NOT EXISTS saved_roommates (
  user_id        INTEGER NOT NULL,
  target_user_id INTEGER NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, target_user_id),
  CONSTRAINT chk_saved_roommates_not_self CHECK (user_id <> target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_roommates_user ON saved_roommates (user_id);

-- Peer-to-peer roommate outreach / connection requests
CREATE TABLE IF NOT EXISTS roommate_requests (
  request_id  SERIAL PRIMARY KEY,
  sender_id   INTEGER NOT NULL,
  receiver_id INTEGER NOT NULL,
  message     TEXT NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_roommate_requests_not_self CHECK (sender_id <> receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_roommate_requests_receiver ON roommate_requests (receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_roommate_requests_sender   ON roommate_requests (sender_id);

-- Resolve any legacy duplicate pending requests (keep oldest, decline newer)
-- before enforcing the partial unique index.
WITH ranked AS (
  SELECT request_id,
         ROW_NUMBER() OVER (
           PARTITION BY sender_id, receiver_id
           ORDER BY created_at ASC, request_id ASC
         ) AS rn
  FROM roommate_requests
  WHERE status = 'pending'
)
UPDATE roommate_requests
SET status = 'declined', updated_at = CURRENT_TIMESTAMP
WHERE request_id IN (SELECT request_id FROM ranked WHERE rn > 1);

CREATE UNIQUE INDEX IF NOT EXISTS uq_roommate_pending_request
  ON roommate_requests (sender_id, receiver_id)
  WHERE status = 'pending';
