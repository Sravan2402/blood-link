const pool = require("../config/db");
const { audit } = require("../services/auditService");
const { cached, invalidatePrefix } = require("../services/cacheService");

const COMPONENTS = ["WHOLE_BLOOD", "PACKED_CELLS", "PLASMA", "PLATELETS"];

async function getBankId(userId) {
  const r = await pool.query("SELECT bank_id FROM blood_banks WHERE user_id=$1", [userId]);
  if (r.rowCount === 0) { const e = new Error("Blood bank profile not found"); e.status = 404; throw e; }
  return r.rows[0].bank_id;
}

/* ---------------- stock ---------------- */

const getInventory = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { group, component, status } = req.query;
    const data = await cached(`inventory:${bankId}:${group || "*"}:${component || "*"}:${status || "*"}`, 5000, async () => {
      const rows = await pool.query(
        `SELECT unit_id, blood_group, component, units, batch_code, collection_date, expiry_date, status, created_at
         FROM inventory_units
         WHERE bank_id=$1
           AND ($2::varchar IS NULL OR blood_group=$2)
           AND ($3::varchar IS NULL OR component=$3)
           AND ($4::varchar IS NULL OR status=$4)
         ORDER BY expiry_date ASC, blood_group`,
        [bankId, group || null, component || null, status || null],
      );
      const summary = await pool.query(
        `SELECT blood_group, component,
                COALESCE(SUM(units) FILTER (WHERE status='AVAILABLE'),0) AS available,
                COALESCE(SUM(units) FILTER (WHERE status='RESERVED'),0)  AS reserved
         FROM inventory_units WHERE bank_id=$1 GROUP BY blood_group, component ORDER BY blood_group, component`,
        [bankId],
      );
      return { units: rows.rows, summary: summary.rows };
    });
    res.status(200).json({ success: true, bank_id: bankId, ...data });
  } catch (err) { next(err); }
};

const addUnits = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { blood_group, component = "WHOLE_BLOOD", units, collection_date, expiry_date, batch_code } = req.body;
    if (!blood_group || !units || !collection_date || !expiry_date) {
      return res.status(400).json({ success: false, message: "blood_group, units, collection_date, expiry_date are required" });
    }
    if (!COMPONENTS.includes(component)) {
      return res.status(400).json({ success: false, message: "Invalid component" });
    }
    const result = await pool.query(
      `INSERT INTO inventory_units (bank_id, blood_group, component, units, collection_date, expiry_date, batch_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [bankId, blood_group, component, Number(units), collection_date, expiry_date, batch_code || null],
    );
    await pool.query(
      `INSERT INTO inventory_movements (bank_id, unit_id, movement_type, units_delta, blood_group, component, actor_id, note)
       VALUES ($1,$2,'ADDED',$3,$4,$5,$6,$7)`,
      [bankId, result.rows[0].unit_id, Number(units), blood_group, component, req.user.user_id, req.body.note || "Batch added"],
    );
    invalidatePrefix(`inventory:${bankId}`);
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "INVENTORY_ADDED", entityType: "INVENTORY_UNIT", entityId: result.rows[0].unit_id, ip: req.ip });
    res.status(201).json({ success: true, message: "Units added", data: result.rows[0] });
  } catch (err) { next(err); }
};

const updateUnit = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { unitId } = req.params;
    const { status, note } = req.body;
    const allowed = { AVAILABLE: "RETURNED", QUARANTINED: "QUARANTINED", DISCARDED: "DISCARDED" };
    if (!allowed[status]) {
      return res.status(400).json({ success: false, message: "status must be AVAILABLE, QUARANTINED or DISCARDED" });
    }
    const unit = await pool.query(
      "SELECT unit_id, blood_group, component, units, status FROM inventory_units WHERE unit_id=$1 AND bank_id=$2",
      [unitId, bankId],
    );
    if (unit.rowCount === 0) { return res.status(404).json({ success: false, message: "Unit not found" }); }
    const updated = await pool.query(
      `UPDATE inventory_units SET status=$1, updated_at=NOW() WHERE unit_id=$2 RETURNING *`,
      [status, unitId],
    );
    await pool.query(
      `INSERT INTO inventory_movements (bank_id, unit_id, movement_type, units_delta, blood_group, component, actor_id, note)
       VALUES ($1,$2,$3,0,$4,$5,$6,$7)`,
      [bankId, unitId, allowed[status], unit.rows[0].blood_group, unit.rows[0].component, req.user.user_id, note || `Status → ${status}`],
    );
    invalidatePrefix(`inventory:${bankId}`);
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `UNIT_${status}`, entityType: "INVENTORY_UNIT", entityId: Number(unitId), ip: req.ip });
    res.status(200).json({ success: true, message: "Unit updated", data: updated.rows[0] });
  } catch (err) { next(err); }
};

const getAlerts = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const settings = await pool.query(
      "SELECT low_stock_threshold, expiry_warn_days FROM bank_alert_settings WHERE bank_id=$1",
      [bankId],
    );
    const threshold = Number(req.query.threshold || settings.rows[0]?.low_stock_threshold || 5);
    const stock = await pool.query(
      `SELECT blood_group,
              COALESCE(SUM(units) FILTER (WHERE status='AVAILABLE'),0) AS available_units
       FROM inventory_units WHERE bank_id=$1 GROUP BY blood_group`,
      [bankId],
    );
    const ALL_GROUPS = ["A+","A-","B+","B-","AB+","AB-","O+","O-"];
    const byGroup = Object.fromEntries(stock.rows.map((r) => [r.blood_group, Number(r.available_units)]));
    const alerts = ALL_GROUPS.map((g) => ({
      blood_group: g,
      available_units: byGroup[g] || 0,
      threshold,
      level: (byGroup[g] || 0) === 0 ? "CRITICAL" : (byGroup[g] || 0) <= threshold ? "LOW" : "OK",
    })).filter((a) => a.level !== "OK");
    res.status(200).json({ success: true, threshold, alerts });
  } catch (err) { next(err); }
};

const getExpiring = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const settings = await pool.query(
      "SELECT expiry_warn_days FROM bank_alert_settings WHERE bank_id=$1",
      [bankId],
    );
    const warnDays = Number(req.query.days || settings.rows[0]?.expiry_warn_days || 7);
    const rows = await pool.query(
      `SELECT unit_id, blood_group, component, units, batch_code, collection_date, expiry_date,
              (expiry_date - CURRENT_DATE) AS days_left
       FROM inventory_units
       WHERE bank_id=$1 AND status='AVAILABLE' AND expiry_date <= CURRENT_DATE + ($2 || ' days')::interval
       ORDER BY expiry_date ASC`,
      [bankId, String(warnDays)],
    );
    const units = rows.rows.map((u) => ({
      ...u,
      days_left: Number(u.days_left),
      classification:
        Number(u.days_left) <= 1 ? "DISCARD_NOW" :
        Number(u.days_left) <= 3 ? "EXPIRING_SOON" : "WATCH",
    }));
    res.status(200).json({ success: true, warn_days: warnDays, units });
  } catch (err) { next(err); }
};

const getMovementHistory = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const limit = Math.min(Number(req.query.limit || 100), 500);
    const rows = await pool.query(
      `SELECT m.movement_id, m.movement_type, m.units_delta, m.blood_group, m.component,
              m.note, m.created_at, u.full_name AS actor_name, m.unit_id
       FROM inventory_movements m
       LEFT JOIN users u ON u.user_id = m.actor_id
       WHERE m.bank_id=$1 ORDER BY m.created_at DESC LIMIT $2`,
      [bankId, limit],
    );
    res.status(200).json({ success: true, count: rows.rowCount, movements: rows.rows });
  } catch (err) { next(err); }
};

const updateAlertSettings = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { low_stock_threshold, expiry_warn_days } = req.body;
    await pool.query(
      `INSERT INTO bank_alert_settings (bank_id, low_stock_threshold, expiry_warn_days)
       VALUES ($1,$2,$3)
       ON CONFLICT (bank_id) DO UPDATE
         SET low_stock_threshold = COALESCE($2, bank_alert_settings.low_stock_threshold),
             expiry_warn_days = COALESCE($3, bank_alert_settings.expiry_warn_days),
             updated_at = NOW()`,
      [bankId, low_stock_threshold ?? null, expiry_warn_days ?? null],
    );
    invalidatePrefix(`inventory:${bankId}`);
    res.status(200).json({ success: true, message: "Alert settings saved" });
  } catch (err) { next(err); }
};

/* ---------------- reservations ---------------- */

const getReservations = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const rows = await pool.query(
      `SELECT r.*, h.hospital_name
       FROM inventory_reservations r
       LEFT JOIN hospitals h ON h.hospital_id = r.hospital_id
       WHERE r.bank_id=$1 ORDER BY r.created_at DESC LIMIT 200`,
      [bankId],
    );
    res.status(200).json({ success: true, count: rows.rowCount, reservations: rows.rows });
  } catch (err) { next(err); }
};

const createReservation = async (req, res, next) => {
  try {
    const { bank_id, blood_group, component = "WHOLE_BLOOD", units, request_id, note, hold_hours = 24 } = req.body;
    if (!bank_id || !blood_group || !units) {
      return res.status(400).json({ success: false, message: "bank_id, blood_group, units are required" });
    }
    let hospitalId = null;
    if (req.user.role === "HOSPITAL") {
      const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [req.user.user_id]);
      if (h.rowCount === 0) { return res.status(404).json({ success: false, message: "Hospital profile not found" }); }
      hospitalId = h.rows[0].hospital_id;
    } else if (req.user.role === "ADMIN" && req.body.hospital_id) {
      hospitalId = req.body.hospital_id;
    } else {
      return res.status(403).json({ success: false, message: "Only hospitals can reserve units" });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // serialize concurrent reservations for the same bank, then verify availability
      await client.query("SELECT pg_advisory_xact_lock($1)", [bank_id]);
      const avail = await client.query(
        `SELECT COALESCE(SUM(units),0) AS available FROM inventory_units
         WHERE bank_id=$1 AND blood_group=$2 AND component=$3 AND status='AVAILABLE'
           AND expiry_date > CURRENT_DATE`,
        [bank_id, blood_group, component],
      );
      if (Number(avail.rows[0].available) < Number(units)) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          success: false,
          message: `Not enough ${blood_group} ${component.toLowerCase().replace("_", " ")} in stock (available: ${avail.rows[0].available})`,
        });
      }
      const created = await client.query(
        `INSERT INTO inventory_reservations
           (bank_id, hospital_id, request_id, blood_group, component, units, status, note, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,'PENDING',$7, NOW() + ($8 || ' hours')::interval)
         RETURNING *`,
        [bank_id, hospitalId, request_id || null, blood_group, component, Number(units), note || null, String(hold_hours)],
      );
      await client.query("COMMIT");
      invalidatePrefix(`inventory:${bank_id}`);
      await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "RESERVATION_CREATED", entityType: "RESERVATION", entityId: created.rows[0].reservation_id, ip: req.ip });
      res.status(201).json({ success: true, message: "Reservation requested", data: created.rows[0] });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) { next(err); }
};

const updateReservation = async (req, res, next) => {
  try {
    const bankId = await getBankId(req.user.user_id);
    const { reservationId } = req.params;
    const { status, note } = req.body;
    const allowed = ["CONFIRMED", "RELEASED", "REJECTED"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: "status must be CONFIRMED, RELEASED or REJECTED (bank-side)" });
    }
    const r = await pool.query(
      "SELECT * FROM inventory_reservations WHERE reservation_id=$1 AND bank_id=$2",
      [reservationId, bankId],
    );
    if (r.rowCount === 0) { return res.status(404).json({ success: false, message: "Reservation not found" }); }
    const reservation = r.rows[0];

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (status === "CONFIRMED") {
        // move units AVAILABLE → RESERVED (fifo by expiry)
        let remaining = reservation.units;
        const fifo = await client.query(
          `SELECT unit_id, units FROM inventory_units
           WHERE bank_id=$1 AND blood_group=$2 AND component=$3 AND status='AVAILABLE' AND expiry_date > CURRENT_DATE
           ORDER BY expiry_date ASC FOR UPDATE`,
          [reservation.bank_id, reservation.blood_group, reservation.component],
        );
        for (const u of fifo.rows) {
          if (remaining <= 0) break;
          const take = Math.min(u.units, remaining);
          if (take === u.units) {
            await client.query("UPDATE inventory_units SET status='RESERVED', updated_at=NOW() WHERE unit_id=$1", [u.unit_id]);
          } else {
            // split the batch: reduce available part, add a reserved part
            await client.query("UPDATE inventory_units SET units=units-$1, updated_at=NOW() WHERE unit_id=$2", [take, u.unit_id]);
            await client.query(
              `INSERT INTO inventory_units (bank_id, blood_group, component, units, batch_code, collection_date, expiry_date, status)
               SELECT bank_id, blood_group, component, $1, batch_code, collection_date, expiry_date, 'RESERVED'
               FROM inventory_units WHERE unit_id=$2`,
              [take, u.unit_id],
            );
          }
          remaining -= take;
        }
        if (remaining > 0) {
          await client.query("ROLLBACK");
          return res.status(409).json({ success: false, message: "Stock changed — not enough units to confirm" });
        }
      }
      if (status === "RELEASED" || status === "REJECTED") {
        // reserved → available again (best effort for held units)
        await client.query(
          `UPDATE inventory_units SET status='AVAILABLE', updated_at=NOW()
           WHERE bank_id=$1 AND blood_group=$2 AND component=$3 AND status='RESERVED' AND unit_id IN (
             SELECT unit_id FROM inventory_units WHERE bank_id=$1 AND blood_group=$2 AND component=$3 AND status='RESERVED' ORDER BY created_at DESC LIMIT $4)`,
          [reservation.bank_id, reservation.blood_group, reservation.component, reservation.units],
        );
      }
      await client.query(
        `UPDATE inventory_reservations SET status=$1, note=COALESCE($2, note), updated_at=NOW() WHERE reservation_id=$3`,
        [status, note || null, reservationId],
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    invalidatePrefix(`inventory:${bankId}`);
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: `RESERVATION_${status}`, entityType: "RESERVATION", entityId: Number(reservationId), ip: req.ip });
    res.status(200).json({ success: true, message: `Reservation ${status.toLowerCase()}` });
  } catch (err) { next(err); }
};

/* ---------------- hospital-facing bank directory ---------------- */

const listBanks = async (req, res, next) => {
  try {
    const { city } = req.query;
    const rows = await pool.query(
      `SELECT b.bank_id, b.bank_name, b.city, b.state, b.address, b.phone, b.verified,
              b.latitude, b.longitude
       FROM blood_banks b
       WHERE ($1::varchar IS NULL OR b.city ILIKE '%' || $1 || '%')
       ORDER BY b.bank_name LIMIT 100`,
      [city || null],
    );
    res.status(200).json({ success: true, count: rows.rowCount, banks: rows.rows });
  } catch (err) { next(err); }
};

const getBankStock = async (req, res, next) => {
  try {
    const { bankId } = req.params;
    const rows = await pool.query(
      `SELECT blood_group, component,
              COALESCE(SUM(units) FILTER (WHERE status='AVAILABLE' AND expiry_date > CURRENT_DATE),0) AS available_units
       FROM inventory_units WHERE bank_id=$1 GROUP BY blood_group, component ORDER BY blood_group, component`,
      [bankId],
    );
    res.status(200).json({ success: true, bank_id: Number(bankId), stock: rows.rows });
  } catch (err) { next(err); }
};

module.exports = {
  getInventory, addUnits, updateUnit, getAlerts, getExpiring,
  getMovementHistory, updateAlertSettings,
  getReservations, createReservation, updateReservation,
  listBanks, getBankStock,
};
