-- ============================================================
-- BloodLink 004 — Blood bank inventory, reservations, movements
-- ============================================================

CREATE TABLE IF NOT EXISTS inventory_units (
  unit_id        SERIAL PRIMARY KEY,
  bank_id        INTEGER NOT NULL REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  blood_group    VARCHAR(5)  NOT NULL,
  component      VARCHAR(20) NOT NULL DEFAULT 'WHOLE_BLOOD'
                 CHECK (component IN ('WHOLE_BLOOD','PACKED_CELLS','PLASMA','PLATELETS')),
  units          INTEGER     NOT NULL DEFAULT 1 CHECK (units > 0),
  batch_code     VARCHAR(40),
  collection_date DATE        NOT NULL,
  expiry_date    DATE        NOT NULL,
  status         VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE'
                 CHECK (status IN ('AVAILABLE','RESERVED','ISSUED','DISCARDED','QUARANTINED')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_reservations (
  reservation_id SERIAL PRIMARY KEY,
  bank_id        INTEGER NOT NULL REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  hospital_id    INTEGER REFERENCES hospitals(hospital_id) ON DELETE SET NULL,
  request_id     INTEGER REFERENCES blood_requests(request_id) ON DELETE SET NULL,
  blood_group    VARCHAR(5)  NOT NULL,
  component      VARCHAR(20) NOT NULL DEFAULT 'WHOLE_BLOOD',
  units          INTEGER     NOT NULL CHECK (units > 0),
  status         VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING','CONFIRMED','FULFILLED','RELEASED','EXPIRED','REJECTED')),
  note           TEXT,
  expires_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  movement_id   SERIAL PRIMARY KEY,
  bank_id       INTEGER NOT NULL REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  unit_id       INTEGER REFERENCES inventory_units(unit_id) ON DELETE SET NULL,
  movement_type VARCHAR(20) NOT NULL
                CHECK (movement_type IN ('ADDED','RESERVED','ISSUED','DISCARDED','QUARANTINED','RETURNED','ADJUSTED','EXPIRED')),
  units_delta   INTEGER NOT NULL DEFAULT 0,
  blood_group   VARCHAR(5),
  component     VARCHAR(20),
  actor_id      INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bank_alert_settings (
  bank_id       INTEGER PRIMARY KEY REFERENCES blood_banks(bank_id) ON DELETE CASCADE,
  low_stock_threshold  INTEGER NOT NULL DEFAULT 5,
  expiry_warn_days     INTEGER NOT NULL DEFAULT 7,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_bank     ON inventory_units (bank_id, blood_group, component, status);
CREATE INDEX IF NOT EXISTS idx_inventory_expiry   ON inventory_units (status, expiry_date);
CREATE INDEX IF NOT EXISTS idx_reservation_bank   ON inventory_reservations (bank_id, status);
CREATE INDEX IF NOT EXISTS idx_reservation_hosp   ON inventory_reservations (hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_movement_bank      ON inventory_movements (bank_id, created_at DESC);
