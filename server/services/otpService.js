/**
 * OTP service — email + phone verification codes.
 * Security properties:
 *  - 6-digit numeric code, stored as a bcrypt HASH (never plaintext)
 *  - 5-minute expiry, max 5 wrong attempts, 60-second resend cooldown
 *  - single active code per (user, channel, purpose): re-issue overwrites
 *
 * Storage: Redis with TTL (bl:otp:<channel>:<purpose>:<userId>) — codes are
 * ephemeral security data and live nowhere in PostgreSQL. When REDIS_URL is
 * absent, an in-process TTL map is used instead (single-instance parity);
 * multi-instance deployments should always set REDIS_URL.
 */
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const redis = require("./redisService");
const { sendEmail, sendSms } = require("./gatewayAdapters");

const TTL_MINUTES = 5;
const TTL_S = TTL_MINUTES * 60;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_S = 60;

// ---------- storage layer ----------

const otpKey = (channel, purpose, userId) => `bl:otp:${channel}:${purpose}:${userId}`;
const coolKey = (channel, purpose, userId) => `bl:otpc:${channel}:${purpose}:${userId}`;

// in-process fallback (single instance, no Redis)
const mem = new Map(); // key -> { value, expires }
function memGet(key) {
  const entry = mem.get(key);
  if (!entry) return null;
  if (entry.expires < Date.now()) {
    mem.delete(key);
    return null;
  }
  return entry.value;
}
function memSet(key, value, ttlS) {
  mem.set(key, { value, expires: Date.now() + ttlS * 1000 });
}
function memTtl(key) {
  const entry = mem.get(key);
  if (!entry || entry.expires < Date.now()) return -2;
  return Math.ceil((entry.expires - Date.now()) / 1000);
}
function memSweep() {
  if (mem.size < 500) return;
  for (const [key, entry] of mem) {
    if (entry.expires < Date.now()) mem.delete(key);
  }
}

/** Store {codeHash, attempts, target}; overwriting the key invalidates any previous code. */
async function saveOtp(key, record) {
  const value = JSON.stringify(record);
  if (redis.enabled()) {
    try {
      await redis.getClient().set(key, value, "EX", TTL_S);
      return;
    } catch { /* fall through to memory */ }
  }
  memSet(key, value, TTL_S);
}

async function loadOtp(key) {
  if (redis.enabled()) {
    try {
      const raw = await redis.getClient().get(key);
      if (raw) return { value: raw, ttl: await redis.getClient().ttl(key) };
    } catch { /* fall through to memory */ }
  }
  const raw = memGet(key);
  return raw ? { value: raw, ttl: memTtl(key) } : null;
}

/** Consume (delete) the code. */
async function consumeOtp(key) {
  if (redis.enabled()) {
    try { await redis.getClient().del(key); return; } catch { /* fall through */ }
  }
  mem.delete(key);
}

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function issueOtp({ userId, channel, purpose = "VERIFICATION", target }) {
  memSweep();

  // resend cooldown: SET NX EX 60 — atomic across instances when Redis is on
  if (redis.enabled()) {
    try {
      const placed = await redis.getClient().set(coolKey(channel, purpose, userId), "1", "EX", RESEND_COOLDOWN_S, "NX");
      if (!placed) {
        const wait = await redis.getClient().ttl(coolKey(channel, purpose, userId));
        const err = new Error(`Please wait ${Math.max(wait, 1)}s before requesting another code.`);
        err.status = 429;
        throw err;
      }
    } catch (err) {
      if (err.status === 429) throw err;
      // Redis hiccup → memory cooldown below
      const existing = memTtl(coolKey(channel, purpose, userId));
      if (existing > 0) {
        const err2 = new Error(`Please wait ${existing}s before requesting another code.`);
        err2.status = 429;
        throw err2;
      }
      memSet(coolKey(channel, purpose, userId), "1", RESEND_COOLDOWN_S);
    }
  } else {
    const existing = memTtl(coolKey(channel, purpose, userId));
    if (existing > 0) {
      const err = new Error(`Please wait ${existing}s before requesting another code.`);
      err.status = 429;
      throw err;
    }
    memSet(coolKey(channel, purpose, userId), "1", RESEND_COOLDOWN_S);
  }

  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 8);

  // single active code per slot: overwriting the key invalidates the previous one
  await saveOtp(otpKey(channel, purpose, userId), { codeHash, attempts: 0, target });

  // deliver through the configured gateway (dev transport logs it).
  // A gateway failure must never break the flow — fall back to the dev
  // transport so the code is still shown/logged and the user can continue.
  let delivery = { delivered: false, transport: "dev-log" };
  try {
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
        code,
      });
    }
  } catch (err) {
    console.warn(
      `⚠️ [otp] ${channel} gateway failed (${err.message}); using dev transport instead`,
    );
    delivery = { delivered: false, transport: "dev-log" };
  }

  // In dev (no real gateway) return the code so flows are testable.
  const exposeCode = process.env.OTP_DEV_EXPOSE !== "false" && !delivery.delivered;
  return { delivered: delivery.delivered, transport: delivery.transport, devCode: exposeCode ? code : undefined };
}

async function verifyOtp({ userId, channel, purpose = "VERIFICATION", code }) {
  const record = await loadOtp(otpKey(channel, purpose, userId));
  if (!record) {
    const err = new Error("No active code. Request a new one.");
    err.status = 400;
    throw err;
  }

  let otp;
  try {
    otp = JSON.parse(record.value);
  } catch {
    const err = new Error("No active code. Request a new one.");
    err.status = 400;
    throw err;
  }

  if (record.ttl !== undefined && record.ttl <= 0) {
    const err = new Error("Code expired. Request a new one.");
    err.status = 400;
    throw err;
  }
  if (otp.attempts >= MAX_ATTEMPTS) {
    const err = new Error("Too many wrong attempts. Request a new code.");
    err.status = 429;
    throw err;
  }

  const ok = await bcrypt.compare(String(code), otp.codeHash);
  if (!ok) {
    // bump attempts, preserving the remaining TTL
    otp.attempts += 1;
    const remaining = record.ttl > 0 ? record.ttl : TTL_S;
    const value = JSON.stringify(otp);
    if (redis.enabled()) {
      try { await redis.getClient().set(otpKey(channel, purpose, userId), value, "EX", remaining); }
      catch { memSet(otpKey(channel, purpose, userId), value, remaining); }
    } else {
      memSet(otpKey(channel, purpose, userId), value, remaining);
    }
    const left = MAX_ATTEMPTS - otp.attempts;
    const err = new Error(`Incorrect code. ${Math.max(left, 0)} attempts left.`);
    err.status = 400;
    throw err;
  }

  // success → consume (single use)
  await consumeOtp(otpKey(channel, purpose, userId));

  // mark the contact verified (identity state belongs in PostgreSQL)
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
