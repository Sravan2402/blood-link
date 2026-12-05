-- ============================================================
-- BloodLink 005 — Donation camps
-- ============================================================

CREATE TABLE IF NOT EXISTS camps (
  camp_id          SERIAL PRIMARY KEY,
  organizer_id     INTEGER NOT NULL REFERENCES camp_organizers(organizer_id) ON DELETE CASCADE,
  title            VARCHAR(160) NOT NULL,
  description      TEXT,
  venue            VARCHAR(200) NOT NULL,
  city             VARCHAR(80)  NOT NULL,
  state            VARCHAR(80),
  latitude         DOUBLE PRECISION,
  longitude        DOUBLE PRECISION,
  start_at         TIMESTAMPTZ  NOT NULL,
  end_at           TIMESTAMPTZ  NOT NULL,
  capacity         INTEGER      NOT NULL DEFAULT 50,
  booked           INTEGER      NOT NULL DEFAULT 0,
  status           VARCHAR(16)  NOT NULL DEFAULT 'SCHEDULED'
                   CHECK (status IN ('SCHEDULED','ONGOING','COMPLETED','CANCELLED')),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT camp_time_order CHECK (end_at > start_at)
);

CREATE TABLE IF NOT EXISTS camp_registrations (
  registration_id SERIAL PRIMARY KEY,
  camp_id         INTEGER NOT NULL REFERENCES camps(camp_id) ON DELETE CASCADE,
  donor_id        INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  slot_at         TIMESTAMPTZ,
  status          VARCHAR(16) NOT NULL DEFAULT 'REGISTERED'
                  CHECK (status IN ('REGISTERED','ATTENDED','CANCELLED')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT camp_reg_unique UNIQUE (camp_id, donor_id)
);

CREATE TABLE IF NOT EXISTS camp_collections (
  collection_id SERIAL PRIMARY KEY,
  camp_id       INTEGER NOT NULL REFERENCES camps(camp_id) ON DELETE CASCADE,
  donor_id      INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  blood_group   VARCHAR(5) NOT NULL,
  units         INTEGER    NOT NULL DEFAULT 1,
  collected_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_camp_organizer ON camps (organizer_id, status);
CREATE INDEX IF NOT EXISTS idx_camp_city_time ON camps (city, start_at DESC);
CREATE INDEX IF NOT EXISTS idx_camp_status    ON camps (status, start_at);
CREATE INDEX IF NOT EXISTS idx_campreg_camp   ON camp_registrations (camp_id, status);
CREATE INDEX IF NOT EXISTS idx_campreg_donor  ON camp_registrations (donor_id, status);
CREATE INDEX IF NOT EXISTS idx_camccoll_camp  ON camp_collections (camp_id);
