-- ============================================================
-- BloodLink 009 — Align legacy column names + facility timestamps
-- (upgrade path for databases created by earlier builds; idempotent)
-- Plain SQL only — no procedural blocks (portable to Supabase/Neon
-- and minimal Postgres distributions).
-- ============================================================

-- facility tables get created_at (admin directory shows join dates)
ALTER TABLE hospitals        ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE blood_banks      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE camp_organizers  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- matches table: legacy controller writes priority_score; a unique index on
-- (request_id, donor_id) backs ON CONFLICT DO NOTHING. Databases that used
-- the interim `priority` name are handled by scripts/fix-priority-column.js.
ALTER TABLE blood_request_matches ADD COLUMN IF NOT EXISTS priority_score NUMERIC(8,2);
ALTER TABLE blood_request_matches ADD COLUMN IF NOT EXISTS distance_km NUMERIC(8,3);
ALTER TABLE blood_request_matches ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'CANDIDATE';
CREATE UNIQUE INDEX IF NOT EXISTS match_request_donor_uidx
  ON blood_request_matches (request_id, donor_id);
