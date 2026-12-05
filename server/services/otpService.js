/**
 * OTP service — email + phone verification codes.
 * Security properties:
 *  - 6-digit numeric code, stored as a bcrypt HASH (never plaintext)
 *  - 5-minute expiry, max 5 wrong attempts, 60-second resend cooldown
 *  - single active code per (user, channel, purpose): re-issue overwrites
 */
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { sendEmail, sendSms } = require("./gatewayAdapters");

const TTL_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function issueOtp({ userId, channel, purpose = "VERIFICATION", target }) {
  // resend cooldown
  const recent = await pool.query(
    `SELECT created_at FROM otp_codes
     WHERE user_id=$1 AND channel=$2 AND purpose=$3
       AND created_at > NOW() - INTERVAL '60 seconds'
     ORDER BY created_at DESC LIMIT 1`,
    [userId, channel, purpose],
  );
  if (recent.rowCount > 0) {
    const elapsed = Date.now() - new Date(recent.rows[0].created_at).getTime();
    const wait = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    const err = new Error(`Please wait ${wait}s before requesting another code.`);
    err.status = 429;
    throw err;
  }

  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 8);

  // invalidate previous active codes for this slot
  await pool.query(
    `UPDATE otp_codes SET consumed_at = NOW()
     WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND consumed_at IS NULL`,
    [userId, channel, purpose],
  );

  await pool.query(
    `INSERT INTO otp_codes (user_id, channel, purpose, code_hash, target, expires_at)
     VALUES ($1,$2,$3,$4,$5, NOW() + INTERVAL '${TTL_MINUTES} minutes')`,
    [userId, channel, purpose, codeHash, target],
  );

  // deliver through the configured gateway (dev transport logs it)
  let delivery = { delivered: false, transport: "dev-log" };
  if (channel === "EMAIL") {
    delivery = await sendEmail({
      to: target,
      subject: "BloodLink verification code",
      text: `Your BloodLink verification code is ${code}. It expires in ${TTL_MINUTES} minutes. Do not share this code.`,
    });
  } else {
    delivery = await sendSms({
      to: target,
      text: `BloodLink verification code: ${code} (expires in ${TTL_MINUTES} min). Do not share it.`,
    });
  }

  // In dev (no real gateway) return the code so flows are testable.
  const exposeCode = process.env.OTP_DEV_EXPOSE !== "false" && !delivery.delivered;
  return { delivered: delivery.delivered, transport: delivery.transport, devCode: exposeCode ? code : undefined };
}

async function verifyOtp({ userId, channel, purpose = "VERIFICATION", code }) {
  const rows = await pool.query(
    `SELECT otp_id, code_hash, expires_at, attempts, consumed_at
     FROM otp_codes
     WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId, channel, purpose],
  );

  if (rows.rowCount === 0) {
    const err = new Error("No active code. Request a new one.");
    err.status = 400;
    throw err;
  }

  const otp = rows.rows[0];

  if (new Date(otp.expires_at) < new Date()) {
    const err = new Error("Code expired. Request a new one.");
    err.status = 400;
    throw err;
  }
  if (otp.attempts >= MAX_ATTEMPTS) {
    const err = new Error("Too many wrong attempts. Request a new code.");
    err.status = 429;
    throw err;
  }

  const ok = await bcrypt.compare(String(code), otp.code_hash);
  if (!ok) {
    await pool.query("UPDATE otp_codes SET attempts = attempts + 1 WHERE otp_id=$1", [otp.otp_id]);
    const left = MAX_ATTEMPTS - otp.attempts - 1;
    const err = new Error(`Incorrect code. ${Math.max(left, 0)} attempts left.`);
    err.status = 400;
    throw err;
  }

  await pool.query("UPDATE otp_codes SET consumed_at = NOW() WHERE otp_id=$1", [otp.otp_id]);

  // mark the contact verified
  if (channel === "EMAIL") {
    await pool.query("UPDATE users SET email_verified = TRUE WHERE user_id=$1", [userId]);
  } else {
    await pool.query("UPDATE users SET phone_verified = TRUE WHERE user_id=$1", [userId]);
  }
  await pool.query(
    `UPDATE users SET is_verified = (email_verified AND phone_verified) WHERE user_id=$1`,
    [userId],
  );

  return true;
}

module.exports = { issueOtp, verifyOtp, TTL_MINUTES };
