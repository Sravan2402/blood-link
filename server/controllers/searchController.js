const pool = require("../config/db");
const { cached } = require("../services/cacheService");

/**
 * Global search — one endpoint, role-aware results, LIMIT-bounded,
 * ILIKE on indexed name columns. Pagination via LIMIT; no full scans.
 */
const globalSearch = async (req, res, next) => {
  try {
    const q = (req.query.q || "").trim();
    if (q.length < 2) {
      return res.status(200).json({ success: true, query: q, results: { requests: [], donors: [], hospitals: [], camps: [] } });
    }
    const like = `%${q}%`;
    const role = req.user.role;

    // short-TTL cache: search is advisory data, 30s staleness is invisible
    const results = await cached(`search:${role}:${q.toLowerCase()}`, 30_000, async () => {

    const requests = ["ADMIN", "HOSPITAL", "DONOR"].includes(role)
      ? await pool.query(
          `SELECT request_id, patient_name, blood_group, city, urgency, status, created_at
           FROM blood_requests
           WHERE patient_name ILIKE $1 OR city ILIKE $1
           ORDER BY created_at DESC LIMIT 10`,
          [like],
        )
      : { rowCount: 0, rows: [] };

    const donors = role === "ADMIN" || role === "HOSPITAL"
      ? await pool.query(
          `SELECT d.donor_id, u.full_name, d.blood_group, d.city, d.available_for_requests
           FROM donors d JOIN users u ON u.user_id = d.user_id
           WHERE u.full_name ILIKE $1 OR d.city ILIKE $1
           LIMIT 10`,
          [like],
        )
      : { rowCount: 0, rows: [] };

    const hospitals = await pool.query(
      `SELECT hospital_id, hospital_name, city, verified
       FROM hospitals WHERE hospital_name ILIKE $1 OR city ILIKE $1 LIMIT 10`,
      [like],
    );

    const banks = await pool.query(
      `SELECT bank_id, bank_name, city, verified
       FROM blood_banks WHERE bank_name ILIKE $1 OR city ILIKE $1 LIMIT 10`,
      [like],
    );

    const camps = await pool.query(
      `SELECT camp_id, title, city, status, start_at
       FROM camps WHERE title ILIKE $1 OR city ILIKE $1 ORDER BY start_at DESC LIMIT 10`,
      [like],
    );

      return {
        requests: requests.rows,
        donors: donors.rows,
        hospitals: hospitals.rows,
        blood_banks: banks.rows,
        camps: camps.rows,
      };
    });

    res.status(200).json({
      success: true,
      query: q,
      results,
    });
  } catch (err) { next(err); }
};

module.exports = { globalSearch };
