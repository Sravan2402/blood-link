-- ============================================================
-- BloodLink 011 — Facility verification (ABDM / eRaktKosh backed)
--   hospitals: ABDM Health Facility Registry ID (HFR) + eRaktKosh
--              license trail; verified_via records WHAT backed the
--              approval decision:
--     ABDM_HFR   — matched against ABDM Health Facility Registry
--     ERAKTKOSH  — matched against licensed blood bank registry
--                  (Drugs & Cosmetics Form 28-B)
--     MANUAL     — admin document-based review (provisional trust)
--   blood_banks: Form 28-B license number (verifiable on eRaktKosh)
--   Unverified facilities are hard-gated from request creation at the
--   controller level (FACILITY_NOT_VERIFIED).
-- ============================================================

ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS abdm_facility_id VARCHAR(64);
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS license_number     VARCHAR(64);
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS verified_via       VARCHAR(24);

ALTER TABLE blood_banks ADD COLUMN IF NOT EXISTS license_number VARCHAR(64);
ALTER TABLE blood_banks ADD COLUMN IF NOT EXISTS verified_via   VARCHAR(24);

CREATE INDEX IF NOT EXISTS idx_hospitals_abdm ON hospitals (abdm_facility_id)
  WHERE abdm_facility_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_hospitals_verified ON hospitals (verified);
CREATE INDEX IF NOT EXISTS idx_banks_verified ON blood_banks (verified);
