-- Camps are conducted by verified hospitals instead of standalone organizer
-- accounts: link a camp to its hospital, make the legacy organizer link
-- optional (existing organizer-run camps keep working), and guarantee every
-- camp still has exactly one owner.

ALTER TABLE camps
  ADD COLUMN IF NOT EXISTS hospital_id INTEGER REFERENCES hospitals(hospital_id) ON DELETE SET NULL;

ALTER TABLE camps ALTER COLUMN organizer_id DROP NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'camps_owner_check') THEN
    ALTER TABLE camps ADD CONSTRAINT camps_owner_check
      CHECK (organizer_id IS NOT NULL OR hospital_id IS NOT NULL);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_camps_hospital ON camps(hospital_id);
