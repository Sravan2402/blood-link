const pool = require("../config/db");
const { issueOtp, verifyOtp } = require("../services/otpService");
const { audit } = require("../services/auditService");

/**
 * Registration OTP flow:
 *  POST /api/auth/verify/email/request   → sends code to the account's email
 *  POST /api/auth/verify/email           → checks the code, marks email_verified
 *  POST /api/auth/verify/phone/request   → sends code to the account's phone (SMS)
 *  POST /api/auth/verify/phone           → checks the code, marks phone_verified
 *  GET  /api/auth/verify/status          → what is still missing
 * The requester is the freshly registered (JWT-less) user, so identification
 * is by email + role — the same keys the register/login flow uses.
 */
async function resolveUser(req) {
  const { email, role } = req.body || {};
  if (req.user?.user_id) {
    const own = await pool.query(
      "SELECT user_id, full_name, email, phone, role, email_verified, phone_verified, is_verified FROM users WHERE user_id=$1",
      [req.user.user_id],
    );
    if (own.rowCount === 0) { const e = new Error("User not found"); e.status = 404; throw e; }
    return own.rows[0];
  }
  if (!email) { const e = new Error("email is required"); e.status = 400; throw e; }
  const found = await pool.query(
    "SELECT user_id, full_name, email, phone, role, email_verified, phone_verified, is_verified FROM users WHERE email=$1",
    [email],
  );
  if (found.rowCount === 0) { const e = new Error("User not found"); e.status = 404; throw e; }
  // If a role was supplied it must match — prevents cross-account OTP probing.
  if (role && found.rows[0].role !== role.toUpperCase()) {
    const e = new Error("Account not found for this role"); e.status = 404; throw e;
  }
  return found.rows[0];
}

const requestEmailOtp = async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    if (user.email_verified) {
      return res.status(200).json({ success: true, message: "Email already verified", email_verified: true });
    }
    const result = await issueOtp({ userId: user.user_id, channel: "EMAIL", target: user.email });
    await audit({ actorId: user.user_id, action: "OTP_EMAIL_REQUESTED", entityType: "USER", entityId: user.user_id, ip: req.ip });
    res.status(200).json({
      success: true,
      message: result.delivered
        ? `Verification code sent to ${user.email}.`
        : "Dev transport: the code is returned below and printed in the server log.",
      channel: "EMAIL",
      expires_in_minutes: 5,
      delivery: result.transport,
      devCode: result.devCode,
    });
  } catch (err) { next(err); }
};

const verifyEmailOtp = async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    const { code } = req.body;
    if (!code) { return res.status(400).json({ success: false, message: "code is required" }); }
    await verifyOtp({ userId: user.user_id, channel: "EMAIL", code });
    const status = await verificationStatus(user.user_id);
    await audit({ actorId: user.user_id, action: "EMAIL_VERIFIED", entityType: "USER", entityId: user.user_id, ip: req.ip });
    res.status(200).json({ success: true, message: "Email verified", ...status });
  } catch (err) { next(err); }
};

const requestPhoneOtp = async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    if (user.phone_verified) {
      return res.status(200).json({ success: true, message: "Phone already verified", phone_verified: true });
    }
    const result = await issueOtp({ userId: user.user_id, channel: "SMS", target: user.phone });
    await audit({ actorId: user.user_id, action: "OTP_SMS_REQUESTED", entityType: "USER", entityId: user.user_id, ip: req.ip });
    res.status(200).json({
      success: true,
      message: result.delivered
        ? `Verification code sent to ${user.phone}.`
        : "Dev transport: the code is returned below and printed in the server log.",
      channel: "SMS",
      expires_in_minutes: 5,
      delivery: result.transport,
      devCode: result.devCode,
    });
  } catch (err) { next(err); }
};

const verifyPhoneOtp = async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    const { code } = req.body;
    if (!code) { return res.status(400).json({ success: false, message: "code is required" }); }
    await verifyOtp({ userId: user.user_id, channel: "SMS", code });
    const status = await verificationStatus(user.user_id);
    await audit({ actorId: user.user_id, action: "PHONE_VERIFIED", entityType: "USER", entityId: user.user_id, ip: req.ip });
    res.status(200).json({ success: true, message: "Mobile number verified", ...status });
  } catch (err) { next(err); }
};

async function verificationStatus(userId) {
  const r = await pool.query(
    "SELECT email_verified, phone_verified, is_verified FROM users WHERE user_id=$1",
    [userId],
  );
  const row = r.rows[0];
  return {
    email_verified: row.email_verified,
    phone_verified: row.phone_verified,
    is_verified: row.is_verified,
    fully_verified: row.email_verified && row.phone_verified,
  };
}

const getVerificationStatus = async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    res.status(200).json({ success: true, ...(await verificationStatus(user.user_id)) });
  } catch (err) { next(err); }
};

module.exports = {
  requestEmailOtp,
  verifyEmailOtp,
  requestPhoneOtp,
  verifyPhoneOtp,
  getVerificationStatus,
  verificationStatus,
};
