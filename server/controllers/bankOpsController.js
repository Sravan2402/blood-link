const pool = require("../config/db");
const { audit } = require("../services/auditService");
const { createNotification } = require("../services/notificationService");

async function getBankId(userId) {
  const r = await pool.query("SELECT bank_id FROM blood_banks WHERE user_id=$1", [userId]);
  if (r.rowCount === 0) { const e = new Error("Blood bank profile not found"); e.status = 404; throw e; }
  return r.rows[0].bank_id;
}
async function getHospitalId(userId) {
  const r = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [userId]);
  if (r.rowCount === 0) { const e = new Error("Hospital profile not found"); e.status = 404; throw e; }
  return r.rows[0].hospital_id;
}

/* ---------------- inquiries (hospital → bank) ---------------- */

const createInquiry = async (req, res, next) => {
  try {
    const { bank_id, blood_group, component = "WHOLE_BLOOD", units = 1, message } = req.body;
    if (!bank_id || !blood_group) {
      return res.status(400).json({ success: false, message: "bank_id and blood_group are required" });
    }
    let hospitalId = null;
    if (req.user.role === "HOSPITAL") hospitalId = await getHospitalId(req.user.user_id);
    const created = await pool.query(
      `INSERT INTO bank_inquiries (bank_id, hospital_id, user_id, blood_group, component, units, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [bank_id, hospitalId, req.user.user_id, blood_group, component, Number(units), message || null],
    );
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "INQUIRY_CREATED", entityType: "INQUIRY", entityId: created.rows[0].inquiry_id, ip: req.ip });
    res.status(201).json({ success: true, message: "Inquiry sent", data: created.rows[0] });
  } catch (err) { next(err); }
};

const listInquiries = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { status } = req.query;
    const rows = await pool.query(
      `SELECT i.*, h.hospital_name
       FROM bank_inquiries i
       LEFT JOIN hospitals h ON h.hospital_id = i.hospital_id
       WHERE i.bank_id=$1 AND ($2::varchar IS NULL OR i.status=$2)
       ORDER BY i.created_at DESC LIMIT 200`,
      [bankId, status || null],
    );
    res.status(200).json({ success: true, count: rows.rowCount, inquiries: rows.rows });
  } catch (err) { next(err); }
};

const respondToInquiry = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { inquiryId } = req.params;
    const { response_message, status = "RESPONDED" } = req.body;
    if (!response_message) { return res.status(400).json({ success: false, message: "response_message is required" }); }
    const updated = await pool.query(
      `UPDATE bank_inquiries SET response_message=$1, status=$2, responded_at=NOW()
       WHERE inquiry_id=$3 AND bank_id=$4 RETURNING inquiry_id, user_id`,
      [response_message, status, inquiryId, bankId],
    );
    if (updated.rowCount === 0) { return res.status(404).json({ success: false, message: "Inquiry not found" }); }
    if (updated.rows[0].user_id) {
      createNotification({
        userId: updated.rows[0].user_id,
        title: "Inquiry response",
        message: response_message.slice(0, 200),
        type: "GENERAL",
      }).catch(() => {});
    }
    res.status(200).json({ success: true, message: "Response sent" });
  } catch (err) { next(err); }
};

/* ---------------- transfers (bank ⇄ hospital) ---------------- */

const createTransfer = async (req, res, next) => {
  try {
    const { to_hospital_id, blood_group, component = "WHOLE_BLOOD", units, urgency = "MEDIUM", note } = req.body;
    if (!to_hospital_id || !blood_group || !units) {
      return res.status(400).json({ success: false, message: "to_hospital_id, blood_group, units are required" });
    }
    let fromBankId = null;
    let fromHospitalId = null;
    if (req.user.role === "BLOOD_BANK") fromBankId = await getBankId(req.user.user_id);
    else if (req.user.role === "HOSPITAL") fromHospitalId = await getHospitalId(req.user.user_id);
    else { return res.status(403).json({ success: false, message: "Only blood banks or hospitals can create transfers" }); }

    const created = await pool.query(
      `INSERT INTO transfer_requests
         (from_bank_id, from_hospital_id, to_hospital_id, blood_group, component, units, urgency, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [fromBankId, fromHospitalId, to_hospital_id, blood_group, component, Number(units), urgency, note || null],
    );
    const target = await pool.query("SELECT user_id FROM hospitals WHERE hospital_id=$1", [to_hospital_id]);
    if (target.rowCount > 0) {
      createNotification({
        userId: target.rows[0].user_id,
        title: "Transfer incoming",
        message: `${units} unit(s) ${blood_group} are on the way from ${fromBankId ? "a blood bank" : "a hospital"}.`,
        type: "GENERAL",
      }).catch(() => {});
    }
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "TRANSFER_CREATED", entityType: "TRANSFER", entityId: created.rows[0].transfer_id, ip: req.ip });
    res.status(201).json({ success: true, message: "Transfer created", data: created.rows[0] });
  } catch (err) { next(err); }
};

const listTransfers = async (req, res, next) => {
  try {
    let rows;
    if (req.user.role === "BLOOD_BANK") {
      const bankId = await getBankId(req.user.user_id);
      rows = await pool.query(
        `SELECT t.*, h.hospital_name AS to_hospital
         FROM transfer_requests t LEFT JOIN hospitals h ON h.hospital_id = t.to_hospital_id
         WHERE t.from_bank_id=$1 ORDER BY t.created_at DESC LIMIT 200`,
        [bankId],
      );
    } else if (req.user.role === "HOSPITAL") {
      const hospitalId = await getHospitalId(req.user.user_id);
      rows = await pool.query(
        `SELECT t.*, b.bank_name AS from_bank, h2.hospital_name AS from_hospital
         FROM transfer_requests t
         LEFT JOIN blood_banks b ON b.bank_id = t.from_bank_id
         LEFT JOIN hospitals h2 ON h2.hospital_id = t.from_hospital_id
         WHERE t.to_hospital_id=$1 ORDER BY t.created_at DESC LIMIT 200`,
        [hospitalId],
      );
    } else {
      return res.status(403).json({ success: false, message: "Only blood banks or hospitals can view transfers" });
    }
    res.status(200).json({ success: true, count: rows.rowCount, transfers: rows.rows });
  } catch (err) { next(err); }
};

const updateTransfer = async (req, res, next) => {
  try {
    const { transferId } = req.params;
    const { status, response_note } = req.body;
    const allowed = ["APPROVED", "DISPATCHED", "COMPLETED", "DECLINED", "CANCELLED"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: `status must be one of ${allowed.join(", ")}` });
    }
    // receiver confirms; sender may cancel
    const t = await pool.query("SELECT * FROM transfer_requests WHERE transfer_id=$1", [transferId]);
    if (t.rowCount === 0) { return res.status(404).json({ success: false, message: "Transfer not found" }); }
    const tr = t.rows[0];
    if (status === "CANCELLED") {
      if (req.user.role === "BLOOD_BANK" && tr.from_bank_id) {
        const bankId = await getBankId(req.user.user_id);
        if (tr.from_bank_id !== bankId) { return res.status(403).json({ success: false, message: "Not your transfer" }); }
      } else if (req.user.role === "HOSPITAL" && tr.from_hospital_id) {
        const hospitalId = await getHospitalId(req.user.user_id);
        if (tr.from_hospital_id !== hospitalId) { return res.status(403).json({ success: false, message: "Not your transfer" }); }
      } else {
        return res.status(403).json({ success: false, message: "Not authorized" });
      }
    } else {
      const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [req.user.user_id]);
      if (h.rowCount === 0 || h.rows[0].hospital_id !== tr.to_hospital_id) {
        return res.status(403).json({ success: false, message: "Only the receiving hospital can update this transfer" });
      }
    }
    const updated = await pool.query(
      `UPDATE transfer_requests SET status=$1, response_note=COALESCE($2, response_note), updated_at=NOW()
       WHERE transfer_id=$3 RETURNING *`,
      [status, response_note || null, transferId],
    );
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `TRANSFER_${status}`, entityType: "TRANSFER", entityId: Number(transferId), ip: req.ip });
    res.status(200).json({ success: true, message: `Transfer ${status.toLowerCase()}`, data: updated.rows[0] });
  } catch (err) { next(err); }
};

/* ---------------- hospital-to-hospital requests ---------------- */

const createHospitalRequest = async (req, res, next) => {
  try {
    const fromHospitalId = await getHospitalId(req.user.user_id);
    const { to_hospital_id, blood_group, units = 1, urgency = "HIGH", patient_name, needed_before, message } = req.body;
    if (!to_hospital_id || !blood_group) {
      return res.status(400).json({ success: false, message: "to_hospital_id and blood_group are required" });
    }
    if (Number(to_hospital_id) === fromHospitalId) {
      return res.status(400).json({ success: false, message: "Cannot send a request to your own hospital" });
    }
    const created = await pool.query(
      `INSERT INTO hospital_requests
         (from_hospital_id, to_hospital_id, blood_group, units, urgency, patient_name, needed_before, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [fromHospitalId, to_hospital_id, blood_group, Number(units), urgency, patient_name || null, needed_before || null, message || null],
    );
    const target = await pool.query("SELECT user_id FROM hospitals WHERE hospital_id=$1", [to_hospital_id]);
    if (target.rowCount > 0) {
      createNotification({
        userId: target.rows[0].user_id,
        title: "Hospital request",
        message: `A hospital requests ${units} unit(s) of ${blood_group}.`,
        type: "BLOOD_REQUEST",
      }).catch(() => {});
    }
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "H2H_REQUEST_CREATED", entityType: "HOSPITAL_REQUEST", entityId: created.rows[0].h2h_id, ip: req.ip });
    res.status(201).json({ success: true, message: "Request sent", data: created.rows[0] });
  } catch (err) { next(err); }
};

const listHospitalRequests = async (req, res, next) => {
  try {
    const hospitalId = await getHospitalId(req.user.user_id);
    const { direction = "all" } = req.query;
    const rows = await pool.query(
      `SELECT hr.*, h1.hospital_name AS from_hospital, h2.hospital_name AS to_hospital
       FROM hospital_requests hr
       JOIN hospitals h1 ON h1.hospital_id = hr.from_hospital_id
       JOIN hospitals h2 ON h2.hospital_id = hr.to_hospital_id
       WHERE ($1 = 'out' AND hr.from_hospital_id = $2)
          OR ($1 = 'in'  AND hr.to_hospital_id = $2)
          OR ($1 = 'all' AND (hr.from_hospital_id = $2 OR hr.to_hospital_id = $2))
       ORDER BY hr.created_at DESC LIMIT 200`,
      [direction, hospitalId],
    );
    res.status(200).json({ success: true, count: rows.rowCount, requests: rows.rows });
  } catch (err) { next(err); }
};

const updateHospitalRequest = async (req, res, next) => {
  try {
    const { h2hId } = req.params;
    const { status, response_note } = req.body;
    const allowed = ["ACCEPTED", "DECLINED", "FULFILLED", "CANCELLED"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: `status must be one of ${allowed.join(", ")}` });
    }
    const r = await pool.query("SELECT * FROM hospital_requests WHERE h2h_id=$1", [h2hId]);
    if (r.rowCount === 0) { return res.status(404).json({ success: false, message: "Request not found" }); }
    const req0 = r.rows[0];
    const hospitalId = await getHospitalId(req.user.user_id);

    if (["ACCEPTED", "DECLINED", "FULFILLED"].includes(status) && req0.to_hospital_id !== hospitalId) {
      return res.status(403).json({ success: false, message: "Only the receiving hospital can update this request" });
    }
    if (status === "CANCELLED" && req0.from_hospital_id !== hospitalId) {
      return res.status(403).json({ success: false, message: "Only the requesting hospital can cancel" });
    }
    const updated = await pool.query(
      `UPDATE hospital_requests SET status=$1, response_note=COALESCE($2, response_note), updated_at=NOW()
       WHERE h2h_id=$3 RETURNING *`,
      [status, response_note || null, h2hId],
    );
    const otherUserId = await pool.query(
      `SELECT u.user_id FROM hospitals h JOIN users u ON u.user_id=h.user_id
       WHERE h.hospital_id = $1`,
      [status === "CANCELLED" ? req0.to_hospital_id : req0.from_hospital_id],
    );
    if (otherUserId.rowCount > 0) {
      createNotification({
        userId: otherUserId.rows[0].user_id,
        title: `Hospital request ${status.toLowerCase()}`,
        message: `Your hospital request was ${status.toLowerCase()}.`,
        type: "GENERAL",
      }).catch(() => {});
    }
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `H2H_${status}`, entityType: "HOSPITAL_REQUEST", entityId: Number(h2hId), ip: req.ip });
    res.status(200).json({ success: true, message: `Request ${status.toLowerCase()}`, data: updated.rows[0] });
  } catch (err) { next(err); }
};

const listHospitalsDirectory = async (req, res, next) => {
  try {
    const { city } = req.query;
    const rows = await pool.query(
      `SELECT h.hospital_id, h.hospital_name, h.city, h.state, h.verified, h.latitude, h.longitude
       FROM hospitals h
       WHERE ($1::varchar IS NULL OR h.city ILIKE '%' || $1 || '%')
       ORDER BY h.hospital_name LIMIT 200`,
      [city || null],
    );
    res.status(200).json({ success: true, count: rows.rowCount, hospitals: rows.rows });
  } catch (err) { next(err); }
};

module.exports = {
  createInquiry, listInquiries, respondToInquiry,
  createTransfer, listTransfers, updateTransfer,
  createHospitalRequest, listHospitalRequests, updateHospitalRequest,
  listHospitalsDirectory,
};
