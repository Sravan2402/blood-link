/**
 * Daily outreach scheduler — proactive jobs that pull users back even
 * when they haven't opened the app:
 *
 *   reEngagement       donors inactive 14+ days      → push + email
 *   eligibilityReminder 90-day deferral just ended   → push + email
 *   campReminders      camps starting within 24 h    → push + SMS
 *   inventoryExpiry    units expiring within 7 days  → push + email (bank)
 *
 * Runs once per day at OUTREACH_HOUR IST (default 9:00). Fully idempotent:
 * every send claims its (user, channel, template, day) slot in
 * notification_deliveries, so restarts or overlapping runs never
 * double-send. SCHEDULER_ENABLED=0 disables (tests/benchmarks).
 */
const pool = require("../config/db");
const { deliverToMany } = require("./outboundService");

const dayEpoch = () => Math.floor(Date.now() / 86_400_000);

async function reEngagement() {
  const result = await pool.query(
    `SELECT u.user_id
       FROM users u
       JOIN donors d ON d.user_id = u.user_id
      WHERE u.role = 'DONOR'
        AND u.status = 'ACTIVE'
        AND d.available_for_requests
        AND u.created_at < NOW() - INTERVAL '14 days'
        AND (u.last_login_at IS NULL OR u.last_login_at < NOW() - INTERVAL '14 days')
      LIMIT 500`,
  );
  return deliverToMany(
    result.rows.map((r) => ({ userId: r.user_id, vars: {} })),
    {
      priority: "MEDIUM",
      templateKey: "re_engage_14d",
      refType: "re_engage",
      refId: dayEpoch(),
      compose: () => ({
        title: "Patients are waiting for donors like you 🩸",
        body: "Hospitals near you post new requests every week. Open BloodLink to check your matches.",
        url: "/donor",
        emailSubject: "Your next donation opportunity is close by",
        emailText:
          "Hi! Hospitals near you have posted new blood requests this week. " +
          "Open BloodLink to see pending matches and stay available — one donation can save up to three lives.",
      }),
    },
  );
}

async function eligibilityReminder() {
  const result = await pool.query(
    `SELECT d.user_id
       FROM donors d
       JOIN users u ON u.user_id = d.user_id AND u.status = 'ACTIVE'
      WHERE d.available_for_requests
        AND d.eligibility_status
        AND d.last_donation_date <= CURRENT_DATE - 90
        AND d.last_donation_date >= CURRENT_DATE - 120
      LIMIT 500`,
  );
  return deliverToMany(
    result.rows.map((r) => ({ userId: r.user_id, vars: {} })),
    {
      priority: "MEDIUM",
      templateKey: "donor_eligible_90d",
      refType: "eligibility",
      refId: dayEpoch(),
      compose: () => ({
        title: "You can donate blood again 🩸",
        body: "It's been 90 days since your last donation — you're eligible today. Find a camp or hospital nearby.",
        url: "/donor/nearby-camps",
        emailSubject: "You're eligible to donate again",
        emailText:
          "90 days have passed since your last donation and you are eligible again. " +
          "Open BloodLink to find nearby camps and open requests.",
      }),
    },
  );
}

async function campReminders() {
  const camps = await pool.query(
    `SELECT c.camp_id, c.title, c.venue, c.city, c.start_at,
            ARRAY_AGG(DISTINCT u.user_id) AS user_ids
       FROM camps c
       JOIN camp_registrations cr ON cr.camp_id = c.camp_id
       JOIN donors d ON d.donor_id = cr.donor_id
       JOIN users u ON u.user_id = d.user_id AND u.status = 'ACTIVE'
      WHERE c.status = 'SCHEDULED'
        AND c.start_at BETWEEN NOW() AND NOW() + INTERVAL '24 hours'
      GROUP BY c.camp_id, c.title, c.venue, c.city, c.start_at`,
  );

  const summaries = [];
  for (const camp of camps.rows) {
    const when = new Date(camp.start_at).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    });
    summaries.push(
      await deliverToMany(
        camp.user_ids.map((id) => ({ userId: id, vars: {} })),
        {
          priority: "HIGH",
          templateKey: "camp_reminder_24h",
          refType: "camp",
          refId: camp.camp_id,
          compose: () => ({
            title: `Tomorrow: ${camp.title}`,
            body: `Camp at ${camp.venue}, ${camp.city} — ${when}. Your slot is reserved.`,
            url: "/donor/camps",
            smsText: `BloodLink: "${camp.title}" camp tomorrow ${when} at ${camp.venue}, ${camp.city}. Your slot is reserved.`,
          }),
        },
      ),
    );
  }
  return { camps: camps.rowCount, summaries };
}

async function inventoryExpiry() {
  const banks = await pool.query(
    `SELECT b.bank_id, b.user_id, COUNT(*) AS expiring_units,
            STRING_AGG(DISTINCT iu.blood_group, ', ') AS groups
       FROM inventory_units iu
       JOIN blood_banks b ON b.bank_id = iu.bank_id
      WHERE iu.status = 'AVAILABLE'
        AND iu.expiry_date <= CURRENT_DATE + 7
      GROUP BY b.bank_id, b.user_id`,
  );
  const day = dayEpoch();
  const summaries = [];
  for (const bank of banks.rows) {
    summaries.push(
      await deliverToUserSafe(bank.user_id, {
        priority: "BANK_ALERT",
        templateKey: "inventory_expiry_7d",
        refType: "inventory",
        refId: bank.bank_id * 100_000 + day, // per bank, per day
        compose: () => ({}),
        title: `${bank.expiring_units} unit(s) expiring within 7 days`,
        body: `Groups ${bank.groups} — plan transfers or prioritize issuance.`,
        url: "/bloodbank/expiring",
        emailSubject: `BloodLink: ${bank.expiring_units} units expiring this week`,
        emailText: `${bank.expiring_units} unit(s) (groups ${bank.groups}) expire within 7 days. Review the expiring-stock page to transfer or issue them first.`,
      }),
    );
  }
  return { banks: banks.rowCount, summaries };
}

// deliverToMany for a single recipient list of one
async function deliverToUserSafe(userId, opts) {
  const { deliverToUser } = require("./outboundService");
  const message = { ...(opts.compose ? opts.compose() : {}) };
  delete opts.compose;
  return deliverToUser(userId, { ...opts, ...message });
}

async function runAll() {
  const jobs = [
    ["re_engagement", reEngagement],
    ["eligibility_reminder", eligibilityReminder],
    ["camp_reminders", campReminders],
    ["inventory_expiry", inventoryExpiry],
  ];
  for (const [name, job] of jobs) {
    try {
      const result = await job();
      console.log(`⏰ outreach job "${name}":`, JSON.stringify(result));
    } catch (err) {
      console.error(`⏰ outreach job "${name}" failed:`, err.message);
    }
  }
}

let armed = false;
function start() {
  if (armed || process.env.SCHEDULER_ENABLED === "0") return;
  armed = true;

  const hour = Number(process.env.OUTREACH_HOUR ?? 9); // IST hour of day
  const nowIst = Date.now() + 330 * 60000;
  const next = new Date(nowIst);
  next.setUTCHours(hour, 0, 0, 0);
  if (next.getTime() <= nowIst) next.setUTCDate(next.getUTCDate() + 1);
  const delay = next.getTime() - nowIst;

  setTimeout(() => {
    runAll();
    setInterval(runAll, 86_400_000);
  }, delay);

  console.log(
    `⏰ daily outreach scheduled at ${String(hour).padStart(2, "0")}:00 IST ` +
      `(first run in ${Math.round(delay / 60000)} min)`,
  );
}

module.exports = { start, runAll };
