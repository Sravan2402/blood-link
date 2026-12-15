-- Registry-backed hospital verification (tier 1).
--
-- hospitals.pmjay.gov.in publishes the PMJAY empanelled-hospital list as an
-- Excel/CSV export. scripts/import-registry.js loads that export here, and
-- hospital signup auto-matches against it (unique name or empanelment-id
-- match → verified immediately, verified_via = 'PMJAY_MATCH'). Everything
-- else keeps falling back to the existing admin review endpoint.
CREATE TABLE IF NOT EXISTS registry_hospitals (
  registry_id    SERIAL PRIMARY KEY,
  source         VARCHAR(16)  NOT NULL DEFAULT 'PMJAY',
  facility_name  VARCHAR(255) NOT NULL,
  name_norm      VARCHAR(255) NOT NULL,
  city           VARCHAR(80),
  state          VARCHAR(80),
  phone          VARCHAR(40),
  empanelment_id VARCHAR(80),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registry_hospitals_name
  ON registry_hospitals (name_norm);
CREATE INDEX IF NOT EXISTS idx_registry_hospitals_empanel
  ON registry_hospitals (empanelment_id)
  WHERE empanelment_id IS NOT NULL;
