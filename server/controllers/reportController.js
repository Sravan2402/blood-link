const pool = require("../config/db");
const { cached } = require("../services/cacheService");

/** Aggregated rows that power the Reports pages + CSV/Excel/PDF exports. */

const hospitalReport = async (req, res, next) => {
  try {
    const hospital = await pool.query("SELECT hospital_id, hospital_name FROM hospitals WHERE user_id=$1", [req.user.user_id]);
    if (hospital.rowCount === 0) { return res.status(404).json({ success: false, message: "Hospital profile not found" }); }
    const hospitalId = hospital.rows[0].hospital_id;

    const data = await cached(`report:hospital:${hospitalId}`, 10000, async () => {
      const byStatus = await pool.query(
        `SELECT status, COUNT(*) AS count, COALESCE(SUM(units_required),0) AS units
         FROM blood_requests WHERE hospital_id=$1 GROUP BY status`,
        [hospitalId],
      );
      const byGroup = await pool.query(
        `SELECT blood_group, COUNT(*) AS requests, COALESCE(SUM(units_required),0) AS units
         FROM blood_requests WHERE hospital_id=$1 GROUP BY blood_group ORDER BY requests DESC`,
        [hospitalId],
      );
      const byMonth = await pool.query(
        `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
                COUNT(*) AS requests,
                COUNT(*) FILTER (WHERE status='COMPLETED') AS completed
         FROM blood_requests WHERE hospital_id=$1
         GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
        [hospitalId],
      );
      const donations = await pool.query(
        `SELECT to_char(date_trunc('month', dh.donated_at), 'YYYY-MM') AS month,
                COUNT(*) AS donations, COALESCE(SUM(dh.units_donated),0) AS units
         FROM donation_history dh WHERE dh.hospital_id=$1
         GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
        [hospitalId],
      );
      const responseStats = await pool.query(
        `SELECT COUNT(*) AS total_responses,
                COUNT(DISTINCT r.donor_id) AS unique_donors,
                COUNT(*) FILTER (WHERE r.status='SELECTED_BY_HOSPITAL') AS selected
         FROM blood_request_responses r
         JOIN blood_requests br ON br.request_id = r.request_id
         WHERE br.hospital_id=$1`,
        [hospitalId],
      );
      return {
        hospital_name: hospital.rows[0].hospital_name,
        by_status: byStatus.rows.map((r) => ({ ...r, count: Number(r.count), units: Number(r.units) })),
        by_group: byGroup.rows.map((r) => ({ ...r, requests: Number(r.requests), units: Number(r.units) })),
        by_month: byMonth.rows.map((r) => ({ ...r, requests: Number(r.requests), completed: Number(r.completed) })),
        donations: donations.rows.map((r) => ({ ...r, donations: Number(r.donations), units: Number(r.units) })),
        responses: {
          total: Number(responseStats.rows[0].total_responses),
          unique_donors: Number(responseStats.rows[0].unique_donors),
          selected: Number(responseStats.rows[0].selected),
        },
      };
    });

    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
};

const bloodBankReport = async (req, res, next) => {
  try {
    const bank = await pool.query("SELECT bank_id, bank_name FROM blood_banks WHERE user_id=$1", [req.user.user_id]);
    if (bank.rowCount === 0) { return res.status(404).json({ success: false, message: "Blood bank profile not found" }); }
    const bankId = bank.rows[0].bank_id;

    const data = await cached(`report:bank:${bankId}`, 10000, async () => {
      const stock = await pool.query(
        `SELECT blood_group, component,
                COALESCE(SUM(units) FILTER (WHERE status='AVAILABLE'),0) AS available,
                COALESCE(SUM(units) FILTER (WHERE status='RESERVED'),0) AS reserved
         FROM inventory_units WHERE bank_id=$1 GROUP BY 1,2 ORDER BY 1,2`,
        [bankId],
      );
      const movements = await pool.query(
        `SELECT movement_type, COUNT(*) AS events, COALESCE(SUM(units_delta),0) AS units
         FROM inventory_movements WHERE bank_id=$1 GROUP BY 1`,
        [bankId],
      );
      const expiring = await pool.query(
        `SELECT COUNT(*) AS batches, COALESCE(SUM(units),0) AS units
         FROM inventory_units
         WHERE bank_id=$1 AND status='AVAILABLE' AND expiry_date <= CURRENT_DATE + interval '7 days'`,
        [bankId],
      );
      const reservations = await pool.query(
        `SELECT status, COUNT(*) AS count, COALESCE(SUM(units),0) AS units
         FROM inventory_reservations WHERE bank_id=$1 GROUP BY status`,
        [bankId],
      );
      return {
        bank_name: bank.rows[0].bank_name,
        stock: stock.rows.map((r) => ({ ...r, available: Number(r.available), reserved: Number(r.reserved) })),
        movements: movements.rows.map((r) => ({ ...r, events: Number(r.events), units: Number(r.units) })),
        expiring: { batches: Number(expiring.rows[0].batches), units: Number(expiring.rows[0].units) },
        reservations: reservations.rows.map((r) => ({ ...r, count: Number(r.count), units: Number(r.units) })),
      };
    });

    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
};

const campReport = async (req, res, next) => {
  try {
    // hospital staff see their hospital's camps; legacy organizers their own
    let scope;
    if (req.user.role === "HOSPITAL") {
      const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [req.user.user_id]);
      if (h.rowCount === 0) { return res.status(404).json({ success: false, message: "Hospital profile not found" }); }
      scope = { column: "hospital_id", id: h.rows[0].hospital_id };
    } else {
      const o = await pool.query("SELECT organizer_id FROM camp_organizers WHERE user_id=$1", [req.user.user_id]);
      if (o.rowCount === 0) { return res.status(404).json({ success: false, message: "Organizer profile not found" }); }
      scope = { column: "organizer_id", id: o.rows[0].organizer_id };
    }
    const rows = await pool.query(
      `SELECT c.title, c.city, c.status, c.start_at::date AS date, c.capacity, c.booked,
              (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id=c.camp_id AND r.status='ATTENDED') AS attended,
              (SELECT COALESCE(SUM(col.units),0) FROM camp_collections col WHERE col.camp_id=c.camp_id) AS units_collected
       FROM camps c WHERE c.${scope.column}=$1 ORDER BY c.start_at DESC`,
      [scope.id],
    );
    res.status(200).json({
      success: true,
      data: { camps: rows.rows.map((r) => ({ ...r, attended: Number(r.attended), units_collected: Number(r.units_collected) })) },
    });
  } catch (err) { next(err); }
};

module.exports = { hospitalReport, bloodBankReport, campReport };
