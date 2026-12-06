-- ============================================================
-- BloodLink 012 — OTP storage removed from PostgreSQL
-- OTP codes now live exclusively in Redis with TTL
-- (bl:otp:<channel>:<purpose>:<user>, 5-minute expiry) or in the
-- in-process fallback map when REDIS_URL is absent. They were
-- ephemeral security data; the audit need is served by the
-- users.email_verified / phone_verified flags set on successful
-- verification. Safe to drop: unredeemed codes simply expire.
-- ============================================================

DROP TABLE IF EXISTS otp_codes;
