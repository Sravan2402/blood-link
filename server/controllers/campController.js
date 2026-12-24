const pool = require("../config/db");
const { cached, invalidatePrefix } = require("../services/cacheService");
const { audit } = require("../services/auditService");
const { createNotification } = require("../services/notificationService");

/**
 * Owner scope for the caller: a hospital staff account (camps run by the
 * hospital — no separate organizer account) or a legacy organizer.
 */
async function getCampScope(userId, role) {
  if (role === "HOSPITAL") {
    const r = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [userId]);
    if (r.rowCount === 0) { const e = new Error("Hospital profile not found"); e.status = 404; throw e; }
    return { column: "hospital_id", id: r.rows[0].hospital_id };
  }
  const r = await pool.query("SELECT organizer_id FROM camp_organizers WHERE user_id=$1", [userId]);
  if (r.rowCount === 0) { const e = new Error("Camp organizer profile not found"); e.status = 404; throw e; }
  return { column: "organizer_id", id: r.rows[0].organizer_id };
}

const listCamps = async (req, res, next) => {
  try {
    const { city, status, upcoming } = req.query;
    // public browse view — 30s cache, invalidated on camp create/update
    const rows = await cached(
      `camps:${city || "*"}:${status || "*"}:${upcoming || "*"}`,
      30_000,
      () => pool.query(
      `SELECT c.camp_id, c.title, c.description, c.venue, c.city, c.state, c.latitude, c.longitude,
              c.start_at, c.end_at, c.capacity, c.booked, c.status,
              COALESCE(o.organization_name, h.hospital_name) AS organization_name,
              COALESCE(u.full_name, uh.full_name) AS organizer_name
       FROM camps c
       LEFT JOIN camp_organizers o ON o.organizer_id = c.organizer_id
       LEFT JOIN users u ON u.user_id = o.user_id
       LEFT JOIN hospitals h ON h.hospital_id = c.hospital_id
       LEFT JOIN users uh ON uh.user_id = h.user_id
       WHERE ($1::varchar IS NULL OR c.city ILIKE '%' || $1 || '%')
         AND (($2::varchar IS NULL AND c.status <> 'PENDING') OR c.status = $2)
         AND ($3::boolean IS NULL OR ($3 AND c.start_at > NOW()) OR (NOT $3))
       ORDER BY c.start_at ASC LIMIT 100`,
        [city || null, status || null, upcoming === "true" ? true : upcoming === "false" ? false : null],
      ),
      );
    res.status(200).json({ success: true, count: rows.rowCount, camps: rows.rows });
  } catch (err) { next(err); }
};

const createCamp = async (req, res, next) => {
  try {
    // camps are conducted by verified hospitals only — no organizer accounts
    if (req.user.role !== "HOSPITAL") {
      return res.status(403).json({ success: false, message: "Only hospitals can create camps" });
    }
    const hosp = await pool.query(
      "SELECT hospital_id, verified FROM hospitals WHERE user_id=$1",
      [req.user.user_id],
    );
    if (hosp.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Hospital profile not found" });
    }
    if (!hosp.rows[0].verified) {
      return res.status(403).json({
        success: false,
        code: "FACILITY_NOT_VERIFIED",
        message: "Facility not verified — verified hospitals only can conduct camps",
      });
    }
    const { title, description, venue, city, state, latitude, longitude, start_at, end_at, capacity = 50 } = req.body;
    if (!title || !venue || !city || !start_at || !end_at) {
      return res.status(400).json({ success: false, message: "title, venue, city, start_at, end_at are required" });
    }
    if (new Date(end_at) <= new Date(start_at)) {
      return res.status(400).json({ success: false, message: "end_at must be after start_at" });
    }
    const created = await pool.query(
      `INSERT INTO camps (organizer_id, hospital_id, title, description, venue, city, state, latitude, longitude, start_at, end_at, capacity, status)
       VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'PENDING') RETURNING *`,
      [hosp.rows[0].hospital_id, title, description || null, venue, city, state || null,
       latitude != null ? Number(latitude) : null, longitude != null ? Number(longitude) : null,
       start_at, end_at, Number(capacity)],
    );
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "CAMP_CREATED", entityType: "CAMP", entityId: created.rows[0].camp_id, ip: req.ip });
    invalidatePrefix("camps:"); // new camp appears in browse lists
    res.status(201).json({ success: true, message: "Camp created — pending admin approval", data: created.rows[0] });
  } catch (err) { next(err); }
};

const updateCamp = async (req, res, next) => {
  try {
    const scope = await getCampScope(req.user.user_id, req.user.role);
    const { campId } = req.params;
    const { status, title, description, venue, start_at, end_at, capacity, latitude, longitude, state } = req.body;
    const camp = await pool.query(
      `SELECT * FROM camps WHERE camp_id=$1 AND ${scope.column}=$2`,
      [campId, scope.id],
    );
    if (camp.rowCount === 0) { return res.status(404).json({ success: false, message: "Camp not found" }); }

    const transitions = { PENDING: ["CANCELLED"], SCHEDULED: ["ONGOING", "CANCELLED"], ONGOING: ["COMPLETED", "CANCELLED"], COMPLETED: [], CANCELLED: [] };
    if (status && !transitions[camp.rows[0].status]?.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot move camp from ${camp.rows[0].status} to ${status}`,
        allowed: transitions[camp.rows[0].status],
      });
    }
    const updated = await pool.query(
      `UPDATE camps SET
         title = COALESCE($1, title), description = COALESCE($2, description),
         venue = COALESCE($3, venue), state = COALESCE($4, state),
         start_at = COALESCE($5, start_at), end_at = COALESCE($6, end_at),
         capacity = COALESCE($7, capacity), latitude = COALESCE($8, latitude),
         longitude = COALESCE($9, longitude), status = COALESCE($10, status),
         updated_at = NOW()
       WHERE camp_id=$11 RETURNING *`,
      [title || null, description || null, venue || null, state || null, start_at || null, end_at || null,
       capacity != null ? Number(capacity) : null,
       latitude != null ? Number(latitude) : null, longitude != null ? Number(longitude) : null,
       status || null, campId],
    );
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "CAMP_UPDATED", entityType: "CAMP", entityId: Number(campId), metadata: { status }, ip: req.ip });
    invalidatePrefix("camps:");
    res.status(200).json({ success: true, message: "Camp updated", data: updated.rows[0] });
  } catch (err) { next(err); }
};

const registerForCamp = async (req, res, next) => {
  try {
    const donor = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [req.user.user_id]);
    if (donor.rowCount === 0) { return res.status(404).json({ success: false, message: "Donor profile not found" }); }
    const donorId = donor.rows[0].donor_id;
    const { campId } = req.params;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const camp = await client.query(
        "SELECT camp_id, capacity, booked, status, title FROM camps WHERE camp_id=$1 FOR UPDATE",
        [campId],
      );
      if (camp.rowCount === 0) { await client.query("ROLLBACK"); return res.status(404).json({ success: false, message: "Camp not found" }); }
      const c = camp.rows[0];
      if (c.status !== "SCHEDULED" && c.status !== "ONGOING") {
        await client.query("ROLLBACK");
        return res.status(400).json({ success: false, message: `Camp is ${c.status.toLowerCase()} — registration closed` });
      }
      if (c.booked >= c.capacity) {
        await client.query("ROLLBACK");
        return res.status(409).json({ success: false, message: "Camp is full" });
      }
      const dup = await client.query(
        "SELECT 1 FROM camp_registrations WHERE camp_id=$1 AND donor_id=$2",
        [campId, donorId],
      );
      if (dup.rowCount > 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({ success: false, message: "You are already registered for this camp" });
      }
      const reg = await client.query(
        `INSERT INTO camp_registrations (camp_id, donor_id, slot_at) VALUES ($1,$2,$3) RETURNING *`,
        [campId, donorId, req.body.slot_at || null],
      );
      await client.query("UPDATE camps SET booked = booked + 1 WHERE camp_id=$1", [campId]);
      await client.query("COMMIT");
      res.status(201).json({ success: true, message: `Registered for ${c.title}`, data: reg.rows[0] });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) { next(err); }
};

const cancelCampRegistration = async (req, res, next) => {
  try {
    const donor = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [req.user.user_id]);
    if (donor.rowCount === 0) { return res.status(404).json({ success: false, message: "Donor profile not found" }); }
    const { campId } = req.params;
    const result = await pool.query(
      `UPDATE camp_registrations SET status='CANCELLED'
       WHERE camp_id=$1 AND donor_id=$2 AND status='REGISTERED' RETURNING registration_id`,
      [campId, donor.rows[0].donor_id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "No active registration found" });
    }
    await pool.query("UPDATE camps SET booked = GREATEST(booked - 1, 0) WHERE camp_id=$1", [campId]);
    res.status(200).json({ success: true, message: "Registration cancelled" });
  } catch (err) { next(err); }
};

const getCampRegistrations = async (req, res, next) => {
  try {
    const { campId } = req.params;
    // hospital own camps, legacy organizer own camps, or admin
    let where = "c.camp_id = $1";
    const params = [campId];
    if (req.user.role === "HOSPITAL" || req.user.role === "CAMP_ORGANIZER") {
      const scope = await getCampScope(req.user.user_id, req.user.role);
      where += ` AND c.${scope.column} = $2`;
      params.push(scope.id);
    } else if (req.user.role !== "ADMIN") {
      return res.status(403).json({ success: false, message: "Only the hospital, its staff, or an admin can view registrations" });
    }
    const rows = await pool.query(
      `SELECT r.registration_id, r.donor_id, r.status, r.slot_at, r.created_at,
              u.full_name, u.phone, d.blood_group, d.last_donation_date
       FROM camp_registrations r
       JOIN donors d ON d.donor_id = r.donor_id
       JOIN users u ON u.user_id = d.user_id
       JOIN camps c ON c.camp_id = r.camp_id
       WHERE ${where} ORDER BY r.created_at DESC`,
      params,
    );
    res.status(200).json({ success: true, count: rows.rowCount, registrations: rows.rows });
  } catch (err) { next(err); }
};

const markAttendance = async (req, res, next) => {
  try {
    const scope = await getCampScope(req.user.user_id, req.user.role);
    const { campId } = req.params;
    const { donor_id } = req.body;
    if (!donor_id) { return res.status(400).json({ success: false, message: "donor_id is required" }); }
    const camp = await pool.query(`SELECT camp_id, status FROM camps WHERE camp_id=$1 AND ${scope.column}=$2`, [campId, scope.id]);
    if (camp.rowCount === 0) { return res.status(404).json({ success: false, message: "Camp not found" }); }
    const updated = await pool.query(
      `UPDATE camp_registrations SET status='ATTENDED'
       WHERE camp_id=$1 AND donor_id=$2 AND status='REGISTERED' RETURNING registration_id`,
      [campId, donor_id],
    );
    if (updated.rowCount === 0) {
      return res.status(404).json({ success: false, message: "No active registration for this donor" });
    }
    res.status(200).json({ success: true, message: "Attendance marked" });
  } catch (err) { next(err); }
};

const recordCollection = async (req, res, next) => {
  try {
    const scope = await getCampScope(req.user.user_id, req.user.role);
    const { campId } = req.params;
    const { donor_id, blood_group, units = 1 } = req.body;
    if (!donor_id || !blood_group) {
      return res.status(400).json({ success: false, message: "donor_id and blood_group are required" });
    }
    const camp = await pool.query(
      `SELECT camp_id, title, status FROM camps WHERE camp_id=$1 AND ${scope.column}=$2`,
      [campId, scope.id],
    );
    if (camp.rowCount === 0) { return res.status(404).json({ success: false, message: "Camp not found" }); }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const collection = await client.query(
        `INSERT INTO camp_collections (camp_id, donor_id, blood_group, units) VALUES ($1,$2,$3,$4) RETURNING *`,
        [campId, donor_id, blood_group, Number(units)],
      );
      // attendance + donor history update
      await client.query(
        `UPDATE camp_registrations SET status='ATTENDED' WHERE camp_id=$1 AND donor_id=$2 AND status='REGISTERED'`,
        [campId, donor_id],
      );
      await client.query(
        `UPDATE donors SET last_donation_date = CURRENT_DATE WHERE donor_id=$1`,
        [donor_id],
      );
      await client.query(
        `INSERT INTO donation_history (donor_id, camp_id, blood_group, units_donated) VALUES ($1,$2,$3,$4)`,
        [donor_id, campId, blood_group, Number(units)],
      );
      await client.query("COMMIT");

      // notify donor (best effort)
      const donorUser = await pool.query("SELECT user_id FROM donors WHERE donor_id=$1", [donor_id]);
      if (donorUser.rowCount > 0) {
        createNotification({
          userId: donorUser.rows[0].user_id,
          title: "Camp donation recorded",
          message: `Your donation at ${camp.rows[0].title} has been recorded. Thank you!`,
          type: "DONATION_COMPLETED",
        }).catch(() => {});
      }
      await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "CAMP_COLLECTION", entityType: "CAMP", entityId: Number(campId), metadata: { donor_id, blood_group, units }, ip: req.ip });
      res.status(201).json({ success: true, message: "Collection recorded", data: collection.rows[0] });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) { next(err); }
};

const organizerSummary = async (req, res, next) => {
  try {
    const scope = await getCampScope(req.user.user_id, req.user.role);
    const camps = await pool.query(
      `SELECT c.camp_id, c.title, c.city, c.status, c.start_at, c.end_at, c.capacity, c.booked,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id=c.camp_id AND r.status='ATTENDED') AS attended,
              (SELECT COALESCE(SUM(col.units),0) FROM camp_collections col WHERE col.camp_id=c.camp_id) AS units_collected
       FROM camps c WHERE c.${scope.column}=$1 ORDER BY c.start_at DESC`,
      [scope.id],
    );
    const totals = await pool.query(
      `SELECT COUNT(*) AS total_camps,
              COUNT(*) FILTER (WHERE status='SCHEDULED') AS upcoming,
              COALESCE(SUM(booked),0) AS total_registrations
       FROM camps WHERE ${scope.column}=$1`,
      [scope.id],
    );
    res.status(200).json({
      success: true,
      summary: {
        total_camps: Number(totals.rows[0].total_camps),
        upcoming: Number(totals.rows[0].upcoming),
        total_registrations: Number(totals.rows[0].total_registrations),
        camps: camps.rows,
      },
    });
  } catch (err) { next(err); }
};

const donorRegistrations = async (req, res, next) => {
  try {
    const donor = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [req.user.user_id]);
    if (donor.rowCount === 0) { return res.status(404).json({ success: false, message: "Donor profile not found" }); }
    const rows = await pool.query(
      `SELECT r.registration_id, r.camp_id, r.status, r.slot_at,
              c.title, c.venue, c.city, c.start_at, c.end_at, c.status AS camp_status
       FROM camp_registrations r
       JOIN camps c ON c.camp_id = r.camp_id
       WHERE r.donor_id=$1 ORDER BY c.start_at DESC`,
      [donor.rows[0].donor_id],
    );
    res.status(200).json({ success: true, count: rows.rowCount, registrations: rows.rows });
  } catch (err) { next(err); }
};

module.exports = {
  listCamps, createCamp, updateCamp,
  registerForCamp, cancelCampRegistration,
  getCampRegistrations, markAttendance, recordCollection,
  organizerSummary, donorRegistrations,
};
