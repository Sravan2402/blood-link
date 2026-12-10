/**
 * Gateway adapters for OTP / notification delivery.
 *
 * Email: SMTP via nodemailer when SMTP_HOST is configured.
 * SMS:   2Factor (India, OTP-focused) when TWOFACTOR_API_KEY is set —
 *        otherwise the Twilio-compatible REST API when TWILIO_* vars are
 *        configured (works with Twilio and any provider exposing the same
 *        API).
 *
 * When credentials are absent the DEV transport logs the message and the
 * caller may surface the OTP in the API response for testing. Swapping in
 * real credentials later requires ZERO code changes — only .env values.
 */
const nodemailer = require("nodemailer");

const emailConfigured = () => Boolean(process.env.SMTP_HOST);
const twoFactorConfigured = () => Boolean(process.env.TWOFACTOR_API_KEY);
const smsConfigured = () =>
  Boolean(
    twoFactorConfigured() ||
      (process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER),
  );

// 2Factor expects the recipient with country code: +91XXXXXXXXXX.
// Stored numbers may look like "+91 98765 43210" — normalise to "+" + digits,
// assuming the Indian country code for a bare 10-digit number.
function normalizePhone(to) {
  let digits = String(to || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  return "+" + digits;
}

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    });
  }
  return transporter;
}

async function sendEmail({ to, subject, text, html }) {
  if (!emailConfigured()) {
    console.log(`📧 [dev email] to=${to} subject="${subject}"\n${text}`);
    return { delivered: false, transport: "dev-log" };
  }
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || "BloodLink <no-reply@bloodlink.app>",
    to,
    subject,
    text,
    html: html || `<pre style="font:14px/1.6 sans-serif">${text}</pre>`,
  });
  return { delivered: true, transport: "smtp" };
}

async function sendSms({ to, text, code }) {
  // 2Factor takes priority when configured. Its classic API only carries
  // OTP codes, so messages without a code (notifications) stay on the log.
  if (twoFactorConfigured()) {
    if (!code) {
      console.log(`📱 [dev sms] to=${to} :: ${text}`);
      return { delivered: false, transport: "dev-log" };
    }
    const phone = normalizePhone(to);
    const res = await fetch(
      `https://2factor.in/API/V1/${process.env.TWOFACTOR_API_KEY}/SMS/${encodeURIComponent(phone)}/${code}`,
      { method: "GET" },
    );
    let data = {};
    try {
      data = await res.json();
    } catch {
      /* non-JSON body — handled below */
    }
    if (!res.ok || data.Status !== "Success") {
      throw new Error(`2Factor error: ${data.Details || res.status}`);
    }
    return { delivered: true, transport: "2factor" };
  }
  if (!smsConfigured()) {
    console.log(`📱 [dev sms] to=${to} :: ${text}`);
    return { delivered: false, transport: "dev-log" };
  }
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const body = new URLSearchParams({
    To: to,
    From: process.env.TWILIO_FROM_NUMBER,
    Body: text,
  });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`SMS gateway error: ${res.status} ${detail.slice(0, 200)}`);
  }
  return { delivered: true, transport: "twilio" };
}

module.exports = { sendEmail, sendSms, emailConfigured, smsConfigured };
