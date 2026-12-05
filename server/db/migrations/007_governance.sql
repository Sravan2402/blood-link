-- ============================================================
-- BloodLink 007 — Governance: facility verification, content
-- reports / moderation, audit logs
-- ============================================================

CREATE TABLE IF NOT EXISTS facility_verifications (
  verification_id SERIAL PRIMARY KEY,
  actor_user_id   INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  actor_role      VARCHAR(20) NOT NULL,
  facility_id     INTEGER NOT NULL,   -- hospital_id / bank_id / organizer_id
  facility_name   VARCHAR(160),
  status          VARCHAR(12) NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  document_note   TEXT,
  reviewed_by     INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  review_note     TEXT,
  reviewed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_reports (
  report_id    SERIAL PRIMARY KEY,
  reporter_id  INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  target_type  VARCHAR(12) NOT NULL CHECK (target_type IN ('REQUEST','USER','CAMP')),
  target_id    INTEGER NOT NULL,
  reason       VARCHAR(40) NOT NULL,
  details      TEXT,
  status       VARCHAR(16) NOT NULL DEFAULT 'OPEN'
               CHECK (status IN ('OPEN','INVESTIGATING','RESOLVED','DISMISSED')),
  resolution_note TEXT,
  handled_by   INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  handled_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id    SERIAL PRIMARY KEY,
  actor_id    INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  actor_role  VARCHAR(20),
  action      VARCHAR(40) NOT NULL,
  entity_type VARCHAR(24) NOT NULL,
  entity_id   INTEGER,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip          VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verify_actor   ON facility_verifications (actor_role, status);
CREATE INDEX IF NOT EXISTS idx_verify_status  ON facility_verifications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_status  ON content_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_target  ON content_reports (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor    ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity   ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_time     ON audit_logs (created_at DESC);
