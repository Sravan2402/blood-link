-- ============================================================
-- BloodLink 002 — Account verification (OTP via email + SMS)
-- ============================================================

CREATE TABLE IF NOT EXISTS otp_codes (
  otp_id      SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  channel     VARCHAR(10) NOT NULL CHECK (channel IN ('EMAIL','SMS')),
  purpose     VARCHAR(20) NOT NULL DEFAULT 'VERIFICATION'
              CHECK (purpose IN ('VERIFICATION','PASSWORD_RESET','LOGIN')),
  code_hash   VARCHAR(200) NOT NULL,           -- bcrypt hash of the 6-digit code
  target      VARCHAR(160) NOT NULL,           -- email address or phone number used
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  attempts    INTEGER NOT NULL DEFAULT 0,      -- wrong-code attempts (max 5)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_user       ON otp_codes (user_id, channel, purpose);
CREATE INDEX IF NOT EXISTS idx_otp_expiry     ON otp_codes (expires_at);

-- Verified contact bookkeeping on the user row.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_started_at TIMESTAMPTZ;

-- Legacy accounts (created before verification existed) count as verified
-- so their logins never break. New registrations require both OTPs.
UPDATE users SET email_verified = TRUE, phone_verified = TRUE
WHERE is_verified = TRUE
  AND email_verified = FALSE
  AND phone_verified = FALSE;
