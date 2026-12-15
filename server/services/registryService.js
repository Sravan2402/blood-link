const pool = require("../config/db");

/**
 * Lowercase, strip punctuation, collapse whitespace, and drop a trailing
 * venue word so "City Care Hospital" and "City Care" normalize alike.
 * The same function is applied to imported registry rows, so matching is
 * always symmetric.
 */
function normalizeName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+(hospital|hospitals|clinic|clinics|centre|center)$/, "")
    .trim();
}

/**
 * Look a hospital up in the imported PMJAY registry.
 *
 * Strongest signal: exact empanelment-id match (single row).
 * Otherwise: a UNIQUE normalized-name match. Ambiguous names are
 * deliberately skipped so two hospitals sharing a name can never
 * auto-verify the wrong one — they fall through to admin review.
 *
 * Returns the registry row, or null.
 */
async function findHospitalMatch(name, registrationNumber) {
  if (registrationNumber) {
    const byId = await pool.query(
      `SELECT * FROM registry_hospitals
        WHERE source = 'PMJAY' AND empanelment_id = $1
        LIMIT 2`,
      [registrationNumber],
    );
    if (byId.rowCount === 1) return byId.rows[0];
  }

  const norm = normalizeName(name);
  if (!norm) return null;

  const byName = await pool.query(
    `SELECT * FROM registry_hospitals
      WHERE source = 'PMJAY' AND name_norm = $1`,
    [norm],
  );
  if (byName.rowCount === 1) return byName.rows[0];
  return null;
}

module.exports = { normalizeName, findHospitalMatch };
