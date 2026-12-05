-- ============================================================
-- BloodLink 003 — Live donation journey tracking
-- One journey per matched request: donor shares positions,
-- hospital (and donor) watch progress until arrival.
-- ============================================================

CREATE TABLE IF NOT EXISTS donation_journeys (
  journey_id   SERIAL PRIMARY KEY,
  request_id   INTEGER NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
  response_id  INTEGER REFERENCES blood_request_responses(response_id) ON DELETE SET NULL,
  donor_id     INTEGER NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
  hospital_id  INTEGER NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  status       VARCHAR(16) NOT NULL DEFAULT 'SHARING'
               CHECK (status IN ('SHARING','ARRIVED','COMPLETED','CANCELLED')),
  start_lat    DOUBLE PRECISION,
  start_lng    DOUBLE PRECISION,
  last_lat     DOUBLE PRECISION,
  last_lng     DOUBLE PRECISION,
  start_distance_km NUMERIC(8,3),
  last_distance_km  NUMERIC(8,3),
  sharing_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  arrived_at   TIMESTAMPTZ,
  ended_at     TIMESTAMPTZ,
  CONSTRAINT journey_request_unique UNIQUE (request_id)
);

CREATE TABLE IF NOT EXISTS journey_positions (
  position_id SERIAL PRIMARY KEY,
  journey_id  INTEGER NOT NULL REFERENCES donation_journeys(journey_id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  accuracy_m  NUMERIC(8,1),
  speed_kmh   NUMERIC(6,2),
  distance_km NUMERIC(8,3),          -- remaining distance to hospital at this fix
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journey_request  ON donation_journeys (request_id);
CREATE INDEX IF NOT EXISTS idx_journey_donor    ON donation_journeys (donor_id, status);
CREATE INDEX IF NOT EXISTS idx_journey_hospital ON donation_journeys (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_journey_pos      ON journey_positions (journey_id, recorded_at DESC);
