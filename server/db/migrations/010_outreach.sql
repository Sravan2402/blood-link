-- ============================================================
-- BloodLink 010 — Out-of-app outreach (users who never open the app)
--   push_subscriptions    : Web Push endpoints per user (works when the
--                           browser/PWA tab is CLOSED, OS-level delivery)
--   notification_deliveries : audit + dedupe log for every outbound
--                           channel (push / sms / email / whatsapp)
-- ============================================================

CREATE TABLE IF NOT EXISTS push_subscriptions (
  sub_id        SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  endpoint      TEXT    NOT NULL UNIQUE,
  p256dh        TEXT,
  auth          TEXT,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  delivery_id  BIGSERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  channel      VARCHAR(16) NOT NULL
               CHECK (channel IN ('push','sms','email')),
  template_key VARCHAR(40) NOT NULL,
  ref_type     VARCHAR(24),
  ref_id       BIGINT,
  status       VARCHAR(12) NOT NULL DEFAULT 'sent'
               CHECK (status IN ('sent','failed','skipped')),
  transport    VARCHAR(16),
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deliveries_user_time
  ON notification_deliveries (user_id, created_at);

-- One delivery attempt per (user, channel, template, ref): makes the
-- escalation layer idempotent under retries and repeat scheduler runs.
-- ref_id 0 = "no ref"; day-epoch refs turn the rule into "once per day".
CREATE UNIQUE INDEX IF NOT EXISTS uq_deliveries_dedupe
  ON notification_deliveries (user_id, channel, template_key, COALESCE(ref_id, 0));
