# BloodLink API — backend

Express 5 + PostgreSQL + WebSocket. Role-based (DONOR · HOSPITAL · BLOOD_BANK ·
CAMP_ORGANIZER · ADMIN), OTP-verified registration, live donation tracking,
inventory, camps, governance, analytics. Every subsystem is verified by
`npm run smoke` (71 end-to-end checks).

## Quick start

```bash
# 1) point the server at any PostgreSQL (local / Supabase / Neon)
cp .env.example .env          # then edit values

# 2) apply schema migrations (idempotent, safe on an existing database)
npm run migrate

# 3) run
npm run dev                   # or: npm start

# 4) verify everything end-to-end (needs a running server)
npm run smoke
```

### Environment

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | local dev: either this or DB_* | `postgres://user:pass@host/db` — Supabase/Neon/Render/local. SSL auto-enabled for non-localhost unless `DB_SSL=false`. |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | alternative | discrete local Postgres variables |
| `JWT_SECRET` | yes | signs the 4-hour JWTs |
| `PORT` | no | default 5002 |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` `SMTP_SECURE` | no | real email delivery for OTP and outreach. Absent → dev transport (logged) |
| `VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` `VAPID_SUBJECT` | no | Web Push delivery while the app is closed. Generate once: `npx web-push generate-vapid-keys`. Absent → dev transport |
| `OUTREACH_MAX_FANOUT` `SMS_QUIET_START` `SMS_QUIET_END` `SCHEDULER_ENABLED` `OUTREACH_HOUR` | no | escalation guardrails + daily outreach scheduler (re-engagement, 90-day eligibility, camp reminders, inventory expiry) |
| `TWILIO_ACCOUNT_SID` `TWILIO_AUTH_TOKEN` `TWILIO_FROM_NUMBER` | no | real SMS delivery (Twilio-compatible). Absent → dev transport |
| `OTP_DEV_EXPOSE` | no | `false` hides dev OTP codes from API responses once gateways are live |
| `REDIS_URL` | no | enables Redis: cluster-wide rate limiting, shared cache, WebSocket pub/sub fan-out. Absent → in-process fallbacks |
| `PGPOOL_MAX` | no | pool size, default 20 |
| `RATE_LIMIT_GLOBAL` | no | per-IP requests/min, default 3000; `0` disables (benchmarks) |

## Database

- `db/migrations/001…009` — core schema + performance indexes, OTP, tracking,
  inventory, camps, bank ops, governance, certificates/analytics views.
- Migration runner tracks applied files in `schema_migrations`; re-running is a no-op.
- Existing local databases from the earlier build are upgraded in place
  (columns added with `IF NOT EXISTS`; `009` aligns legacy column names).
- Views: `v_daily_donations`, `v_requests_by_city`, `v_stock_by_group`, `v_camp_summary`.

## API map

| Group | Base | Highlights |
|---|---|---|
| Auth | `/api/auth` | register (all 5 roles, auto email-OTP), login (verification gate), profile CRUD, `PATCH /password`, `PUT /preferences`, OTP: `verify/email[/request]`, `verify/phone[/request]`, `verify/status` |
| Requests | `/api/blood-requests` | create (verification-gated: unverified facilities get `403 FACILITY_NOT_VERIFIED`), open/my/get, respond, responses, select, complete, cancel, `nearby-donors?radius&limit`, `find-donors`, donation history, certificates (`/certificates/donor`, `/:donationId`, public `/certificates/verify/:code`) |
| Tracking | `/api/blood-requests/:id/tracking…` | `POST start`, `POST position`, `GET` watch, `PATCH sharing`, `POST arrived` — WebSocket mirrors it |
| Dashboards | `/api/dashboard` | donor / hospital / admin, availability, location |
| Notifications | `/api/notifications` | list, unread, read, read-all (+ WS push to `user:<id>` rooms); Web Push: `GET /vapid-public-key`, `POST /subscribe`, `POST /unsubscribe`; user's own out-of-app delivery log at `GET /deliveries` |
| Blood bank | `/api/blood-banks` | inventory CRUD, alerts, expiring classification, movement history, alert settings, reservations (FIFO hold), inquiries, transfers, directory + `GET /me` |
| Hospitals | `/api/hospitals` | directory, `GET /me`, hospital-to-hospital requests |
| Camps | `/api/camps` | create/update (state machine), donor register/cancel, attendance, collections (writes donation history), organizer summary, donor registrations |
| Admin | `/api/admin` | users (search/suspend), facility verification — `PATCH /facilities/verify` accepts `verified_via` (`ABDM_HFR` / `ERAKTKOSH` / `MANUAL` / `DOCUMENTS`) plus `abdm_facility_id` / `license_number` for a registry-backed audit trail; content reports + moderation, audit logs, `POST /file-report` (any role) |
| Insights | `/api` | `GET /search`, `/insights/forecast`, `/insights/overview`, `/reports/hospital`, `/reports/blood-bank` |
| Health | `/api/health` | liveness + DB latency |

### WebSocket (`/ws?token=<JWT>`)

```
→ { type: "subscribe", room: "request:12" }        // journey room
→ { type: "position", lat, lng, accuracy?, speed? } // donor in journey room
← { type: "position", journeyId, lat, lng, distanceKm, progress, etaMinutes, status }
← { type: "journey", journey: {…} }                 // status transitions
← { type: "notification", … }                       // user:<id> rooms
```

## Performance (measured in the sandbox, 20k donors seeded)

| Endpoint | c=1 | c=10 | c=25 |
|---|---|---|---|
| `GET /` | 3.0–3.8k req/s · ~0.03 ms | 4.4k req/s · 1.8 ms | 4.6k req/s · 4.9 ms (p99 13 ms) |
| `GET /:id/nearby-donors` (geo + score, LIMIT 100) | ~26 ms | 140 ms | 338 ms (p99 520 ms) |

- Donor geo query uses `idx_donor_geo` (bitmap index scan at 20k donors; **2.04 ms** query time in EXPLAIN ANALYZE).
- Geo results are LIMIT-bound (`limit`, default 100) — payloads stay bounded.
- **Facility trust ladder**: registration → dual OTP → admin verification backed by the ABDM Health Facility Registry (HFR ID), the eRaktKosh licensed-blood-bank registry (Form 28-B license), or manual document review — recorded as `verified_via` in the audit trail; unverified facilities cannot post requests.
- Hot aggregations (dashboards, reports, insights, inventory summaries) go through a TTL cache: Redis when configured, in-process LRU otherwise.
- Compression + helmet on; responses bounded; pool sized via `PGPOOL_MAX`.

## Scalability path (single node → cluster)

| Concern | Now (single instance) | With `REDIS_URL` |
|---|---|---|
| Rate limiting | in-process sliding window | cluster-wide sorted-set window |
| Cache | in-process LRU+TTL (dashboards, reports, inventory, **nearby-donors**, **open requests**, **search**, **camps**) | shared cache + short local mirror, write-point prefix invalidation |
| WebSocket rooms | same-process broadcast | Redis Pub/Sub fan-out across instances |
| Sessions/JWT | status recheck per request (DB) | denylist (`bl:deny:user:<id>`) — suspension / password change revokes tokens instantly, zero DB cost |

Run N instances behind a load balancer once `REDIS_URL` is set — no code
changes; sticky sessions are unnecessary because all journey state is in
PostgreSQL. Notifications/OTP delivery can move to queues (BullMQ) later.
OTP codes live in Redis with a 5-minute TTL (bcrypt-hashed, max 5 attempts,
60 s resend cooldown) or in an in-process fallback map — never in PostgreSQL
(the `otp_codes` table was dropped in migration 012; verification outcomes
remain auditable through the `users.email_verified/phone_verified` flags).

## Smoke & load tests

```bash
npm run smoke        # 71 checks across every subsystem (exit code reflects result)
npm run loadtest     # seeds 20k geo donors, EXPLAIN + autocannon on / and nearby-donors
```
