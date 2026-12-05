const pool = require("../config/db");

/**
 * Append-only audit trail. Never throws into the request path —
 * a failed audit write is logged, not fatal.
 */
const audit = async ({ actorId = null, actorRole = null, action, entityType, entityId = null, metadata = {}, ip = null }) => {
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata, ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [actorId, actorRole, action, entityType, entityId, JSON.stringify(metadata), ip],
    );
  } catch (err) {
    console.error("audit write failed:", err.message);
  }
};

module.exports = { audit };
