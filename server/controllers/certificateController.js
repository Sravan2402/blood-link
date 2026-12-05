const crypto = require("crypto");
const pool = require("../config/db");
const { audit } = require("../services/auditService");

/** Every completed donation is certificate-eligible; the code is created lazily. */
async function ensureCertificate(donationId) {
  const existing = await pool.query(
    "SELECT certificate_id, certificate_code, issued_at FROM donation_certificates WHERE donation_id=$1",
    [donationId],
  );
  if (existing.rowCount > 0) return existing.rows[0];
  const code = `BL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const created = await pool.query(
    `INSERT INTO donation_certificates (donation_id, certificate_code) VALUES ($1,$2)
     ON CONFLICT (donation_id) DO UPDATE SET certificate_code = donation_certificates.certificate_code
     RETURNING certificate_id, certificate_code, issued_at`,
    [donationId, code],
  );
  return created.rows[0];
}

const listDonorCertificates = async (req, res, next) => {
  try {
    const donor = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [req.user.user_id]);
    if (donor.rowCount === 0) { return res.status(404).json({ success: false, message: "Donor profile not found" }); }
    const rows = await pool.query(
      `SELECT dh.donation_id, dh.blood_group, dh.units_donated, dh.donated_at,
              h.hospital_name, c.title AS camp_title,
              cert.certificate_code
       FROM donation_history dh
       LEFT JOIN hospitals h ON h.hospital_id = dh.hospital_id
       LEFT JOIN camps c ON c.camp_id = dh.camp_id
       LEFT JOIN donation_certificates cert ON cert.donation_id = dh.donation_id
       WHERE dh.donor_id = $1
       ORDER BY dh.donated_at DESC`,
      [donor.rows[0].donor_id],
    );
    res.status(200).json({ success: true, count: rows.rowCount, certificates: rows.rows });
  } catch (err) { next(err); }
};

const getCertificate = async (req, res, next) => {
  try {
    const { donationId } = req.params;
    const rows = await pool.query(
      `SELECT dh.donation_id, dh.blood_group, dh.units_donated, dh.donated_at,
              u.full_name AS donor_name, u.user_id AS donor_user_id,
              h.hospital_name, h.city AS hospital_city, h.hospital_id,
              dh.camp_id, c.title AS camp_title
       FROM donation_history dh
       JOIN donors d ON d.donor_id = dh.donor_id
       JOIN users u ON u.user_id = d.user_id
       LEFT JOIN hospitals h ON h.hospital_id = dh.hospital_id
       LEFT JOIN camps c ON c.camp_id = dh.camp_id
       WHERE dh.donation_id = $1`,
      [donationId],
    );
    if (rows.rowCount === 0) { return res.status(404).json({ success: false, message: "Donation not found" }); }
    const donation = rows.rows[0];

    // access: the donor themself, the receiving hospital, or an admin
    if (req.user.role === "DONOR" && donation.donor_user_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: "Not your donation record" });
    }
    if (req.user.role === "HOSPITAL" && donation.hospital_id) {
      const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [req.user.user_id]);
      if (h.rowCount === 0 || h.rows[0].hospital_id !== donation.hospital_id) {
        return res.status(403).json({ success: false, message: "Not your hospital's donation record" });
      }
    }

    const cert = await ensureCertificate(donationId);
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "CERTIFICATE_VIEWED", entityType: "DONATION", entityId: Number(donationId), ip: req.ip });
    res.status(200).json({ success: true, data: { donation, certificate: cert } });
  } catch (err) { next(err); }
};

/** Public verification by certificate code (no PII beyond first name + group). */
const verifyCertificate = async (req, res, next) => {
  try {
    const { code } = req.params;
    const rows = await pool.query(
      `SELECT cert.certificate_code, cert.issued_at,
              split_part(u.full_name, ' ', 1) AS donor_first_name,
              dh.blood_group, dh.units_donated, dh.donated_at,
              h.hospital_name, c.title AS camp_title
       FROM donation_certificates cert
       JOIN donation_history dh ON dh.donation_id = cert.donation_id
       JOIN donors d ON d.donor_id = dh.donor_id
       JOIN users u ON u.user_id = d.user_id
       LEFT JOIN hospitals h ON h.hospital_id = dh.hospital_id
       LEFT JOIN camps c ON c.camp_id = dh.camp_id
       WHERE cert.certificate_code = $1`,
      [code],
    );
    if (rows.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Certificate not found — check the code" });
    }
    res.status(200).json({ success: true, valid: true, data: rows.rows[0] });
  } catch (err) { next(err); }
};

module.exports = { listDonorCertificates, getCertificate, verifyCertificate };
