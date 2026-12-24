const pool = require("../config/db");
const { audit } = require("../services/auditService");
const redis = require("../services/redisService");
const { invalidatePrefix } = require("../services/cacheService");

/* ---------------- user governance ---------------- */

const listUsers = async (req, res, next) => {
  try {
    const { q, role, status, limit = 50, offset = 0 } = req.query;
    const rows = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.status, u.is_verified,
              u.created_at, u.last_login_at
       FROM users u
       WHERE ($1::varchar IS NULL OR u.full_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
         AND ($2::varchar IS NULL OR u.role = $2)
         AND ($3::varchar IS NULL OR u.status = $3)
       ORDER BY u.created_at DESC
       LIMIT $4 OFFSET $5`,
      [q || null, role || null, status || null, Math.min(Number(limit), 200), Number(offset)],
    );
    const total = await pool.query(
      `SELECT COUNT(*) AS n FROM users
       WHERE ($1::varchar IS NULL OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
         AND ($2::varchar IS NULL OR role = $2)
         AND ($3::varchar IS NULL OR status = $3)`,
      [q || null, role || null, status || null],
    );
    res.status(200).json({
      success: true,
      count: rows.rowCount,
      total: Number(total.rows[0].n),
      users: rows.rows,
    });
  } catch (err) { next(err); }
};

const setUserStatus = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { status } = req.body;
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ success: false, message: "status must be ACTIVE or SUSPENDED" });
    }
    if (Number(userId) === req.user.user_id) {
      return res.status(400).json({ success: false, message: "You cannot suspend your own account" });
    }
    const updated = await pool.query(
      "UPDATE users SET status=$1, updated_at=NOW() WHERE user_id=$2 RETURNING user_id, full_name, status",
      [status, userId],
    );
    if (updated.rowCount === 0) { return res.status(404).json({ success: false, message: "User not found" }); }
    // revoke existing JWTs immediately on suspend; clear the flag on re-activate
    if (status === "SUSPENDED") await redis.denyUser(Number(userId));
    else await redis.clearDeny(Number(userId));
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `USER_${status}`, entityType: "USER", entityId: Number(userId), ip: req.ip });
    res.status(200).json({ success: true, message: `User ${status.toLowerCase()}`, data: updated.rows[0] });
  } catch (err) { next(err); }
};

/* ---------------- facility verification ---------------- */

const listFacilities = async (req, res, next) => {
  try {
    const { status = "PENDING" } = req.query;
    const hospitals = await pool.query(
      `SELECT h.hospital_id AS facility_id, 'HOSPITAL' AS actor_role, h.hospital_name AS facility_name,
              h.city, h.verified, u.full_name AS contact, u.email, u.phone, h.created_at
       FROM hospitals h JOIN users u ON u.user_id = h.user_id
       WHERE ($1::varchar IS NULL OR (CASE WHEN $1='PENDING' THEN h.verified = FALSE ELSE h.verified = TRUE END))`,
      [status],
    );
    const banks = await pool.query(
      `SELECT b.bank_id AS facility_id, 'BLOOD_BANK' AS actor_role, b.bank_name AS facility_name,
              b.city, b.verified, u.full_name AS contact, u.email, u.phone, b.created_at
       FROM blood_banks b JOIN users u ON u.user_id = b.user_id
       WHERE ($1::varchar IS NULL OR (CASE WHEN $1='PENDING' THEN b.verified = FALSE ELSE b.verified = TRUE END))`,
      [status],
    );
    const organizers = await pool.query(
      `SELECT o.organizer_id AS facility_id, 'CAMP_ORGANIZER' AS actor_role, o.organization_name AS facility_name,
              o.city, o.verified, u.full_name AS contact, u.email, u.phone, o.created_at
       FROM camp_organizers o JOIN users u ON u.user_id = o.user_id
       WHERE ($1::varchar IS NULL OR (CASE WHEN $1='PENDING' THEN o.verified = FALSE ELSE o.verified = TRUE END))`,
      [status],
    );
    const facilities = [...hospitals.rows, ...banks.rows, ...organizers.rows];
    res.status(200).json({ success: true, count: facilities.length, facilities });
  } catch (err) { next(err); }
};

const verifyFacility = async (req, res, next) => {
  try {
    const { actor_role, facility_id, status, review_note, abdm_facility_id, license_number, verified_via } = req.body;
    if (!actor_role || !facility_id || !["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ success: false, message: "actor_role, facility_id and status (APPROVED|REJECTED) are required" });
    }
    const table = { HOSPITAL: ["hospitals", "hospital_id"], BLOOD_BANK: ["blood_banks", "bank_id"], CAMP_ORGANIZER: ["camp_organizers", "organizer_id"] }[actor_role];
    if (!table) { return res.status(400).json({ success: false, message: "actor_role must be HOSPITAL, BLOOD_BANK or CAMP_ORGANIZER" }); }

    const via = ["ABDM_HFR", "ERAKTKOSH", "MANUAL", "DOCUMENTS"].includes(verified_via) ? verified_via : "MANUAL";

    // Registry-backed columns exist only on hospitals and blood banks;
    // build the SET list dynamically so every bind parameter is used.
    const sets = ["verified = $1"];
    const params = [status === "APPROVED", facility_id];
    if (actor_role === "HOSPITAL") {
      sets.push(
        `abdm_facility_id = $${params.length + 1}`,
        `license_number = $${params.length + 2}`,
        `verified_via = $${params.length + 3}`,
      );
      params.push(abdm_facility_id || null, license_number || null, via);
    } else if (actor_role === "BLOOD_BANK") {
      sets.push(
        `license_number = $${params.length + 1}`,
        `verified_via = $${params.length + 2}`,
      );
      params.push(license_number || null, via);
    }

    const updated = await pool.query(
      `UPDATE ${table[0]} SET ${sets.join(", ")} WHERE ${table[1]} = $2 RETURNING *`,
      params,
    );
    if (updated.rowCount === 0) { return res.status(404).json({ success: false, message: "Facility not found" }); }

    const verificationTrail = [
      review_note || null,
      via !== "MANUAL" ? `verified_via=${via}` : null,
      abdm_facility_id ? `ABDM HFR ID=${abdm_facility_id}` : null,
      license_number ? `license=${license_number}` : null,
    ].filter(Boolean).join("; ");

    await pool.query(
      `INSERT INTO facility_verifications (actor_user_id, actor_role, facility_id, facility_name, status, reviewed_by, review_note, reviewed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())`,
      [updated.rows[0].user_id, actor_role, facility_id,
       updated.rows[0].hospital_name || updated.rows[0].bank_name || updated.rows[0].organization_name || null,
       status, req.user.user_id, verificationTrail],
    );

    const owner = await pool.query("SELECT user_id FROM users WHERE user_id=$1", [updated.rows[0].user_id]);
    if (owner.rowCount > 0) {
      pool.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1,$2,$3,'GENERAL')`,
        [owner.rows[0].user_id, `Facility ${status.toLowerCase()}`,
         status === "APPROVED" ? "Your facility has been verified by the BloodLink team." : "Your facility verification was not approved. Contact support."]
      ).catch(() => {});
    }
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `FACILITY_${status}`, entityType: actor_role, entityId: Number(facility_id), ip: req.ip });
    res.status(200).json({ success: true, message: `Facility ${status.toLowerCase()}` });
  } catch (err) { next(err); }
};

/* ---------------- content reports / moderation ---------------- */

const fileReport = async (req, res, next) => {
  try {
    const { target_type, target_id, reason, details } = req.body;
    if (!target_type || !target_id || !reason) {
      return res.status(400).json({ success: false, message: "target_type, target_id and reason are required" });
    }
    if (!["REQUEST", "USER", "CAMP"].includes(target_type)) {
      return res.status(400).json({ success: false, message: "target_type must be REQUEST, USER or CAMP" });
    }
    const created = await pool.query(
      `INSERT INTO content_reports (reporter_id, target_type, target_id, reason, details)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.user_id, target_type, Number(target_id), reason, details || null],
    );
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "REPORT_FILED", entityType: target_type, entityId: Number(target_id), ip: req.ip });
    res.status(201).json({ success: true, message: "Report submitted for review", data: created.rows[0] });
  } catch (err) { next(err); }
};

const listReports = async (req, res, next) => {
  try {
    const { status } = req.query;
    const rows = await pool.query(
      `SELECT r.*, u.full_name AS reporter_name,
              CASE r.target_type
                WHEN 'REQUEST' THEN (SELECT patient_name || ' · ' || blood_group FROM blood_requests WHERE request_id = r.target_id)
                WHEN 'USER' THEN (SELECT full_name FROM users WHERE user_id = r.target_id)
                WHEN 'CAMP' THEN (SELECT title FROM camps WHERE camp_id = r.target_id)
              END AS target_label
       FROM content_reports r
       JOIN users u ON u.user_id = r.reporter_id
       WHERE ($1::varchar IS NULL OR r.status=$1)
       ORDER BY r.created_at DESC LIMIT 200`,
      [status || null],
    );
    res.status(200).json({ success: true, count: rows.rowCount, reports: rows.rows });
  } catch (err) { next(err); }
};

const updateReport = async (req, res, next) => {
  try {
    const { reportId } = req.params;
    const { status, resolution_note } = req.body;
    if (!["OPEN", "INVESTIGATING", "RESOLVED", "DISMISSED"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }
    const updated = await pool.query(
      `UPDATE content_reports
       SET status = $1::varchar,
           resolution_note = COALESCE($2::text, resolution_note),
           handled_by = $3::int,
           handled_at = CASE WHEN $1::varchar IN ('RESOLVED','DISMISSED') THEN NOW() ELSE handled_at END
       WHERE report_id = $4::int RETURNING *`,
      [status, resolution_note || null, req.user.user_id, reportId],
    );
    if (updated.rowCount === 0) { return res.status(404).json({ success: false, message: "Report not found" }); }
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `REPORT_${status}`, entityType: "REPORT", entityId: Number(reportId), ip: req.ip });
    res.status(200).json({ success: true, message: `Report ${status.toLowerCase()}`, data: updated.rows[0] });
  } catch (err) { next(err); }
};

/* ---------------- audit log access ---------------- */

const listAuditLogs = async (req, res, next) => {
  try {
    const { action, entity_type, actor_id, limit = 100, offset = 0 } = req.query;
    const rows = await pool.query(
      `SELECT a.audit_id, a.action, a.entity_type, a.entity_id, a.metadata, a.ip, a.created_at,
              u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs a
       LEFT JOIN users u ON u.user_id = a.actor_id
       WHERE ($1::varchar IS NULL OR a.action = $1)
         AND ($2::varchar IS NULL OR a.entity_type = $2)
         AND ($3::int IS NULL OR a.actor_id = $3)
       ORDER BY a.created_at DESC
       LIMIT $4 OFFSET $5`,
      [action || null, entity_type || null, actor_id ? Number(actor_id) : null, Math.min(Number(limit), 500), Number(offset)],
    );
    res.status(200).json({ success: true, count: rows.rowCount, logs: rows.rows });
  } catch (err) { next(err); }
};

// Camp approval: a new camp sits in PENDING until an admin approves it
// (PENDING -> SCHEDULED, opens donor registration) or rejects it
// (PENDING -> CANCELLED).
const verifyCamp = async (req, res, next) => {
  try {
    const { campId } = req.params;
    const { status, review_note } = req.body;
    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ success: false, message: "status (APPROVED|REJECTED) is required" });
    }
    const camp = await pool.query(
      "SELECT camp_id, organizer_id, hospital_id, title, status FROM camps WHERE camp_id = $1",
      [Number(campId)],
    );
    if (camp.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Camp not found" });
    }
    if (camp.rows[0].status !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: `Only pending camps can be reviewed (camp is ${camp.rows[0].status.toLowerCase()})`,
      });
    }
    const newStatus = status === "APPROVED" ? "SCHEDULED" : "CANCELLED";
    const updated = await pool.query(
      "UPDATE camps SET status = $1, updated_at = NOW() WHERE camp_id = $2 RETURNING *",
      [newStatus, Number(campId)],
    );

    // tell the camp's owner (hospital staff account, or a legacy organizer)
    const owner = camp.rows[0].hospital_id
      ? await pool.query("SELECT user_id FROM hospitals WHERE hospital_id = $1", [camp.rows[0].hospital_id])
      : await pool.query("SELECT user_id FROM camp_organizers WHERE organizer_id = $1", [camp.rows[0].organizer_id]);
    if (owner.rowCount > 0) {
      pool.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1, $2, $3, 'GENERAL')`,
        [owner.rows[0].user_id,
         status === "APPROVED" ? "Camp approved" : "Camp not approved",
         status === "APPROVED"
           ? `Your camp "${camp.rows[0].title}" is live and open for donor registration.`
           : `Your camp "${camp.rows[0].title}" was not approved. Contact support for details.`],
      ).catch(() => {});
    }

    await audit({
      actorId: req.user.user_id, actorRole: req.user.role,
      action: `CAMP_${status}`, entityType: "CAMP", entityId: Number(campId),
      metadata: review_note ? { review_note } : undefined, ip: req.ip,
    });
    invalidatePrefix("camps:"); // browse lists must reflect the decision
    res.status(200).json({ success: true, message: `Camp ${status.toLowerCase()}`, data: updated.rows[0] });
  } catch (err) { next(err); }
};

module.exports = {
  listUsers, setUserStatus,
  listFacilities, verifyFacility, verifyCamp,
  fileReport, listReports, updateReport,
  listAuditLogs,
};
