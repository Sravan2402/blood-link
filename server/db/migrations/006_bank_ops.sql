-- ============================================================
-- BloodLink 006 — Blood bank operations: inquiries + transfers,
-- hospital-to-hospital requests
-- ============================================================

CREATE TABLE IF NOT EXISTS bank_inquiries (
  inquiry_id    SERIAL PRIMARY KEY,
  bank_id       INTEGER NOT NULL REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  hospital_id   INTEGER REFERENCES hospitals(hospital_id) ON DELETE SET NULL,
  user_id       INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  blood_group   VARCHAR(5)  NOT NULL,
  component     VARCHAR(20) NOT NULL DEFAULT 'WHOLE_BLOOD',
  units         INTEGER     NOT NULL DEFAULT 1,
  message       TEXT,
  status        VARCHAR(12) NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN','RESPONDED','CLOSED')),
  response_message TEXT,
  responded_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transfer_requests (
  transfer_id   SERIAL PRIMARY KEY,
  from_bank_id  INTEGER REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  from_hospital_id INTEGER REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  to_hospital_id   INTEGER NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  blood_group   VARCHAR(5)  NOT NULL,
  component     VARCHAR(20) NOT NULL DEFAULT 'WHOLE_BLOOD',
  units         INTEGER     NOT NULL CHECK (units > 0),
  urgency       VARCHAR(10) NOT NULL DEFAULT 'MEDIUM',
  status        VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING','APPROVED','DISPATCHED','COMPLETED','DECLINED','CANCELLED')),
  note          TEXT,
  response_note TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospital_requests (
  h2h_id        SERIAL PRIMARY KEY,
  from_hospital_id INTEGER NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  to_hospital_id   INTEGER NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  blood_group   VARCHAR(5)  NOT NULL,
  units         INTEGER     NOT NULL DEFAULT 1,
  urgency       VARCHAR(10) NOT NULL DEFAULT 'HIGH',
  patient_name  VARCHAR(120),
  needed_before TIMESTAMPTZ,
  message       TEXT,
  status        VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING','ACCEPTED','DECLINED','FULFILLED','CANCELLED')),
  response_note TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiry_bank     ON bank_inquiries (bank_id, status);
CREATE INDEX IF NOT EXISTS idx_transfer_from    ON transfer_requests (from_bank_id, status);
CREATE INDEX IF NOT EXISTS idx_transfer_to      ON transfer_requests (to_hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_h2h_from         ON hospital_requests (from_hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_h2h_to           ON hospital_requests (to_hospital_id, status);
