/**
 * Web Push service — reaches users whose browser/PWA is fully CLOSED.
 *
 * Uses the W3C Push API with VAPID auth. Set VAPID_PUBLIC_KEY /
 * VAPID_PRIVATE_KEY in .env (generate once with:
 *   npx web-push generate-vapid-keys
 * ). Without keys the DEV transport logs the payload instead.
 *
 * Delivery targets survive app closure because the OS push service
 * (Chrome/Firefox/Safari background services) wakes the service worker,
 * which shows the notification — no open tab, no session, no WebSocket.
 */
const pool = require("../config/db");

let webpush = null;
function getClient() {
  if (!webpush) webpush = require("web-push");
  return webpush;
}

const pushConfigured = () =>
  Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

function ensureVapid() {
  if (!pushConfigured()) return false;
  getClient().setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:ops@bloodlink.app",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
  return true;
}

async function saveSubscription(userId, { endpoint, keys, userAgent }) {
  if (!endpoint) throw new Error("endpoint is required");
  const result = await pool.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, last_used_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           p256dh  = EXCLUDED.p256dh,
           auth    = EXCLUDED.auth,
           user_agent = EXCLUDED.user_agent,
           last_used_at = NOW()
     RETURNING sub_id`,
    [userId, endpoint, keys?.p256dh || null, keys?.auth || null, userAgent || null],
  );
  return result.rows[0];
}

async function removeSubscription(userId, endpoint) {
  await pool.query(
    `DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2`,
    [userId, endpoint],
  );
}

/**
 * Send one push to every device registered by the user.
 * Dead endpoints (404/410) are pruned automatically.
 * Returns the number of successful sends.
 */
async function sendToUser(userId, { title, body, url, tag }) {
  const subs = await pool.query(
    `SELECT sub_id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1`,
    [userId],
  );
  if (subs.rowCount === 0) return 0;

  const payload = JSON.stringify({ title, body, url, tag });
  let sent = 0;

  if (!ensureVapid()) {
    console.log(
      `📬 [dev push] to user ${userId}: "${title}" — ${body}${url ? ` → ${url}` : ""}`,
    );
    await pool.query(
      `UPDATE push_subscriptions SET last_used_at = NOW() WHERE user_id = $1`,
      [userId],
    );
    return subs.rowCount;
  }

  const wp = getClient();
  for (const sub of subs.rows) {
    try {
      await wp.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
      );
      sent += 1;
      await pool.query(
        `UPDATE push_subscriptions SET last_used_at = NOW() WHERE sub_id = $1`,
        [sub.sub_id],
      );
    } catch (err) {
      const dead = err.statusCode === 404 || err.statusCode === 410;
      if (dead) {
        await pool.query(`DELETE FROM push_subscriptions WHERE sub_id = $1`, [
          sub.sub_id,
        ]);
      } else {
        console.error(
          `Push failed for user ${userId}: ${err.statusCode || ""} ${err.message}`,
        );
      }
    }
  }
  return sent;
}

module.exports = {
  pushConfigured,
  saveSubscription,
  removeSubscription,
  sendToUser,
};
