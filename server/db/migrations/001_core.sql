-- ============================================================
-- BloodLink 001 — Core schema (reconstruction of the existing
-- live database) + performance indexes.
-- Idempotent: safe to run on a fresh database AND on the
-- existing local database (CREATE TABLE IF NOT EXISTS, and
-- columns are added only when missing).
-- Compatible with: local PostgreSQL 13+, Supabase, Neon.
-- ============================================================

-- ---------- users ----------
CREATE TABLE IF NOT EXISTS users (
  user_id       SERIAL PRIMARY KEY,
  full_name     VARCHAR(120)  NOT NULL,
  email         VARCHAR(160)  NOT NULL UNIQUE,
  phone         VARCHAR(20)   NOT NULL,
  password_hash VARCHAR(200)  NOT NULL,
  role          VARCHAR(20)   NOT NULL
                CHECK (role IN ('DONOR','HOSPITAL','ADMIN','BLOOD_BANK','CAMP_ORGANIZER')),
  profile_image TEXT,
  is_verified   BOOLEAN       DEFAULT FALSE,
  status        VARCHAR(16)   NOT NULL DEFAULT 'ACTIVE'
                CHECK (status IN ('ACTIVE','SUSPENDED')),
  preferences   JSONB         NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Columns that may be missing on the legacy local database.
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified   BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status        VARCHAR(16) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences   JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

-- ---------- donors ----------
CREATE TABLE IF NOT EXISTS donors (
  donor_id                   SERIAL PRIMARY KEY,
  user_id                    INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  blood_group                VARCHAR(5),
  gender                     VARCHAR(10),
  dob                        DATE,
  weight                     NUMERIC(5,2),
  city                       VARCHAR(80),
  latitude                   DOUBLE PRECISION,
  longitude                  DOUBLE PRECISION,
  available_for_requests     BOOLEAN DEFAULT TRUE,
  eligibility_status         BOOLEAN DEFAULT TRUE,
  last_donation_date         DATE,
  alcohol_consumed_recently  BOOLEAN DEFAULT FALSE,
  CONSTRAINT donors_user_unique UNIQUE (user_id)
);

ALTER TABLE donors ADD COLUMN IF NOT EXISTS alcohol_consumed_recently BOOLEAN DEFAULT FALSE;
ALTER TABLE donors ADD COLUMN IF NOT EXISTS weight NUMERIC(5,2);

-- ---------- hospitals ----------
CREATE TABLE IF NOT EXISTS hospitals (
  hospital_id         SERIAL PRIMARY KEY,
  user_id             INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  hospital_name       VARCHAR(160),
  registration_number VARCHAR(60),
  contact_person      VARCHAR(120),
  phone               VARCHAR(20),
  email               VARCHAR(160),
  address             TEXT,
  city                VARCHAR(80),
  state               VARCHAR(80),
  pincode             VARCHAR(10),
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  verified            BOOLEAN DEFAULT FALSE,
  CONSTRAINT hospitals_user_unique UNIQUE (user_id)
);

ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT FALSE;

-- ---------- blood banks ----------
CREATE TABLE IF NOT EXISTS blood_banks (
  bank_id         SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  bank_name       VARCHAR(160),
  license_number  VARCHAR(60),
  contact_person  VARCHAR(120),
  phone           VARCHAR(20),
  email           VARCHAR(160),
  address         TEXT,
  city            VARCHAR(80),
  state           VARCHAR(80),
  pincode         VARCHAR(10),
  latitude        DOUBLE PRECISION,
  longitude       DOUBLE PRECISION,
  verified        BOOLEAN DEFAULT FALSE,
  CONSTRAINT blood_banks_user_unique UNIQUE (user_id)
);

-- ---------- camp organizers ----------
CREATE TABLE IF NOT EXISTS camp_organizers (
  organizer_id      SERIAL PRIMARY KEY,
  user_id           INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  organization_name VARCHAR(160),
  contact_person    VARCHAR(120),
  phone             VARCHAR(20),
  city              VARCHAR(80),
  verified          BOOLEAN DEFAULT FALSE,
  CONSTRAINT camp_organizers_user_unique UNIQUE (user_id)
);

-- ---------- admins ----------
CREATE TABLE IF NOT EXISTS admins (
  admin_id SERIAL PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT admins_user_unique UNIQUE (user_id)
);

-- ---------- blood requests ----------
CREATE TABLE IF NOT EXISTS blood_requests (
  request_id       SERIAL PRIMARY KEY,
  hospital_id      INTEGER NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  blood_group      VARCHAR(5)  NOT NULL,
  units_required   INTEGER     NOT NULL DEFAULT 1,
  patient_name     VARCHAR(120),
  patient_age      INTEGER,
  patient_gender   VARCHAR(10),
  city             VARCHAR(80) NOT NULL,
  hospital_address TEXT,
  urgency          VARCHAR(10) NOT NULL DEFAULT 'MEDIUM'
                   CHECK (urgency IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  emergency        BOOLEAN     NOT NULL DEFAULT FALSE,
  required_before  TIMESTAMPTZ,
  status           VARCHAR(20) NOT NULL DEFAULT 'OPEN'
                   CHECK (status IN ('OPEN','MATCHED','COMPLETED','CANCELLED')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS emergency BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE blood_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ---------- donor responses ----------
CREATE TABLE IF NOT EXISTS blood_request_responses (
  response_id      SERIAL PRIMARY KEY,
  request_id       INTEGER NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
  donor_id         INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  response_message TEXT,
  status           VARCHAR(24) NOT NULL DEFAULT 'ACCEPTED_BY_DONOR'
                   CHECK (status IN ('ACCEPTED_BY_DONOR','SELECTED_BY_HOSPITAL','REJECTED_BY_HOSPITAL','PENDING')),
  responded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE blood_request_responses ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ---------- candidate matches ----------
CREATE TABLE IF NOT EXISTS blood_request_matches (
  match_id       SERIAL PRIMARY KEY,
  request_id     INTEGER NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
  donor_id       INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  radius_km      NUMERIC(6,2),
  distance_km    NUMERIC(8,3),
  priority_score NUMERIC(8,2),
  status         VARCHAR(16) NOT NULL DEFAULT 'CANDIDATE',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT match_request_donor_unique UNIQUE (request_id, donor_id)
);

-- ---------- donation history ----------
CREATE TABLE IF NOT EXISTS donation_history (
  donation_id   SERIAL PRIMARY KEY,
  request_id    INTEGER REFERENCES blood_requests(request_id) ON DELETE SET NULL,
  donor_id      INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  hospital_id   INTEGER REFERENCES hospitals(hospital_id) ON DELETE SET NULL,
  camp_id       INTEGER,  -- set when the donation happened at a camp (added in 005)
  blood_group   VARCHAR(5) NOT NULL,
  units_donated INTEGER    NOT NULL DEFAULT 1,
  donated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE donation_history ADD COLUMN IF NOT EXISTS camp_id INTEGER;

-- ---------- notifications ----------
CREATE TABLE IF NOT EXISTS notifications (
  notification_id    SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title              VARCHAR(160) NOT NULL,
  message            TEXT         NOT NULL,
  type               VARCHAR(32)  NOT NULL DEFAULT 'GENERAL',
  related_request_id INTEGER,
  is_read            BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PERFORMANCE INDEXES
-- Chosen for the hot queries in the controllers/services:
-- geo bounding-box scans, status filters, dashboard aggregates,
-- notification listing, and joins on foreign keys.
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_users_email_role      ON users (email, role);
CREATE INDEX IF NOT EXISTS idx_users_role_status     ON users (role, status);

-- Geo search: bounding-box predicate uses blood_group + flags + lat/lng.
CREATE INDEX IF NOT EXISTS idx_donor_geo
  ON donors (blood_group, available_for_requests, eligibility_status, latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_donor_city            ON donors (city);
CREATE INDEX IF NOT EXISTS idx_donor_user            ON donors (user_id);

CREATE INDEX IF NOT EXISTS idx_hospital_user         ON hospitals (user_id);
CREATE INDEX IF NOT EXISTS idx_hospital_geo          ON hospitals (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_bank_user             ON blood_banks (user_id);
CREATE INDEX IF NOT EXISTS idx_organizer_user        ON camp_organizers (user_id);

-- Request lists: status + recency, hospital scope, urgency ordering.
CREATE INDEX IF NOT EXISTS idx_request_status_created ON blood_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_hospital      ON blood_requests (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_request_city_urgency  ON blood_requests (city, urgency);

CREATE INDEX IF NOT EXISTS idx_response_request      ON blood_request_responses (request_id, status);
CREATE INDEX IF NOT EXISTS idx_response_donor        ON blood_request_responses (donor_id, status);

CREATE INDEX IF NOT EXISTS idx_match_request         ON blood_request_matches (request_id);

CREATE INDEX IF NOT EXISTS idx_donation_donor        ON donation_history (donor_id, donated_at DESC);
CREATE INDEX IF NOT EXISTS idx_donation_hospital     ON donation_history (hospital_id, donated_at DESC);
CREATE INDEX IF NOT EXISTS idx_donation_time         ON donation_history (donated_at DESC);

CREATE INDEX IF NOT EXISTS idx_notification_user     ON notifications (user_id, is_read, created_at DESC);
