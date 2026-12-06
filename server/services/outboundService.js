/**
 * Outbound escalation service — the answer to "what if the user never
 * opens the application?"
 *
 * In-app + WebSocket notifications die with the tab. This layer reaches
 * the user OUTSIDE the app, escalating with urgency:
 *
 *   CRITICAL  → push + SMS + email   (immediately, ignores quiet hours)
 *   HIGH      → push + SMS           (quiet hours: SMS deferred 21:00–08:00 IST)
 *   LOW/MEDIUM→ push                 (silent background delivery)
 *
 * Every attempt is journaled in notification_deliveries with a unique
 * (user, channel, template, ref) claim, so retries and scheduler re-runs
 * never double-send. Channels are pluggable: SMS/email ride the
 * Twilio/SMTP adapters (dev transports when unconfigured), push rides
 * webPushService, and 'whatsapp' is reserved for a future adapter.
 *
 * Safety valve: OUTREACH_MAX_FANOUT caps recipients per fan-out (default
 * 200, nearest first) so a 20 km radius in a dense city can't exhaust an
 * SMS provider's quota in one burst.
 */
const pool = require("../config/db");
const { sendEmail, sendSms } = require("./gatewayAdapters");
const webPushService = require("./webPushService");

const CHANNELS_BY_PRIORITY = {
  CRITICAL: ["push", "sms", "email"],
  HIGH: ["push", "sms"],
  MEDIUM: ["push", "email"],
  LOW: ["push"],
  BANK_ALERT: ["push", "email"], // operational alerts for blood-bank staff
};

const QUIET_START = Number(process.env.SMS_QUIET_START ?? 21); // IST hour
const QUIET_END = Number(process.env.SMS_QUIET_END ?? 8); // IST hour
const MAX_FANOUT = Number(process.env.OUTREACH_MAX_FANOUT ?? 200);

function istHour() {
  return new Date(Date.now() + 330 * 60000).getUTCHours(); // IST = UTC+5:30
}

function isSmsQuietTime() {
  return QUIET_START > QUIET_END
    ? istHour() >= QUIET_START || istHour() < QUIET_END
    : istHour() >= QUIET_START && istHour() < QUIET_END;
}

/**
 * Atomically claim the (user, channel, template, ref) slot. Returns a
 * delivery_id once per combination — zero rows means "already sent".
 */
async function claimDelivery(userId, channel, templateKey, refType, refId) {
  const result = await pool.query(
    `INSERT INTO notification_deliveries
       (user_id, channel, template_key, ref_type, ref_id, status)
     VALUES ($1, $2, $3, $4, $5, 'sent')
     ON CONFLICT (user_id, channel, template_key, COALESCE(ref_id, 0))
     DO NOTHING
     RETURNING delivery_id`,
    [userId, channel, templateKey, refType || null, refId ?? 0],
  );
  return result.rowCount ? result.rows[0].delivery_id : null;
}

async function markDelivery(deliveryId, status, transport, error) {
  await pool.query(
    `UPDATE notification_deliveries
       SET status = $2, transport = $3, error = $4
     WHERE delivery_id = $1`,
    [deliveryId, status, transport, error ? String(error).slice(0, 500) : null],
  );
}

async function sendChannel(userId, channel, message) {
  switch (channel) {
    case "push": {
      const sent = await webPushService.sendToUser(userId, {
        title: message.title,
        body: message.body,
        url: message.url,
        tag: message.tag,
      });
      return { status: sent > 0 ? "sent" : "failed", transport: "web-push" };
    }
    case "sms": {
      const contact = await pool.query(
        `SELECT phone FROM users WHERE user_id = $1`,
        [userId],
      );
      if (!contact.rows[0]?.phone) {
        return { status: "skipped", transport: "no-phone" };
      }
      const result = await sendSms({
        to: contact.rows[0].phone,
        text: message.smsText,
      });
      return { status: result.delivered ? "sent" : "failed", transport: result.transport };
    }
    case "email": {
      const contact = await pool.query(
        `SELECT email FROM users WHERE user_id = $1`,
        [userId],
      );
      if (!contact.rows[0]?.email) {
        return { status: "skipped", transport: "no-email" };
      }
      const result = await sendEmail({
        to: contact.rows[0].email,
        subject: message.emailSubject || message.title,
        text: message.emailText || message.body,
      });
      return { status: result.delivered ? "sent" : "failed", transport: result.transport };
    }
    default:
      return { status: "skipped", transport: "unsupported-channel" };
  }
}

/**
 * Escalate one message to one user.
 * opts: { priority, templateKey, refType, refId, title, body, url, tag,
 *         smsText, emailSubject, emailText }
 */
async function deliverToUser(userId, opts) {
  const priority = CHANNELS_BY_PRIORITY[opts.priority] ? opts.priority : "MEDIUM";
  const channels = CHANNELS_BY_PRIORITY[priority];
  const results = {};

  for (const channel of channels) {
    if (channel === "sms" && priority !== "CRITICAL" && isSmsQuietTime()) {
      const id = await claimDelivery(
        userId, channel, opts.templateKey, opts.refType, opts.refId,
      );
      if (id) await markDelivery(id, "skipped", "quiet-hours");
      results[channel] = "quiet-hours";
      continue;
    }

    const deliveryId = await claimDelivery(
      userId, channel, opts.templateKey, opts.refType, opts.refId,
    );
    if (!deliveryId) {
      results[channel] = "duplicate";
      continue;
    }

    try {
      const outcome = await sendChannel(userId, channel, opts);
      await markDelivery(deliveryId, outcome.status, outcome.transport);
      results[channel] = outcome.status;
    } catch (err) {
      await markDelivery(deliveryId, "failed", "error", err.message);
      results[channel] = "failed";
    }
  }
  return results;
}

/**
 * Fan out to many users. items: [{ userId, vars }] (nearest-first — the
 * cap keeps the closest donors). compose(vars) builds the message per
 * user so distance/name can be personalized.
 * opts: { priority, templateKey, refType, refId, compose }
 */
async function deliverToMany(items, opts) {
  const cap = Number.isFinite(MAX_FANOUT) && MAX_FANOUT > 0 ? MAX_FANOUT : items.length;
  const batch = items.slice(0, cap);
  if (items.length > cap) {
    console.log(
      `📣 outreach capped: ${items.length} recipients → first ${cap} (OUTREACH_MAX_FANOUT)`,
    );
  }

  const summaries = await Promise.allSettled(
    batch.map((item) =>
      deliverToUser(item.userId, {
        ...opts,
        ...(opts.compose ? opts.compose(item.vars || {}) : {}),
      }),
    ),
  );

  const summary = { users: batch.length, ok: 0, failed: 0 };
  for (const s of summaries) {
    if (s.status === "fulfilled") summary.ok += 1;
    else summary.failed += 1;
  }
  return summary;
}

module.exports = { deliverToUser, deliverToMany, CHANNELS_BY_PRIORITY, isSmsQuietTime };
