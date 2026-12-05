# BloodLink — Frontend/Backend Integration Report

**Status: every feature is now backed by a real endpoint.** The demo/localStorage
fallbacks below remain as graceful degradation when the API is unreachable, but
the backend now implements all of them.

Backend base: `http://localhost:5002` (dev proxy `/api` → see `vite.config.js`).
Full endpoint map: `server/README.md`. Backend verification: `npm run smoke`
(71 checks, all passing) + `npm run loadtest`.

## Auth & verification

| Endpoint | Used by | Notes |
|---|---|---|
| `POST /api/auth/register` | Register — all 5 roles | response includes `verification.devCode` while gateways are in dev mode |
| `POST /api/auth/login` | Login | returns `403 VERIFICATION_REQUIRED` until email+phone OTPs are verified (new accounts) |
| `POST /api/auth/verify/email/request` · `/verify/email` | OTP screen | 6-digit code, 5-min TTL, 5 attempts, 60 s resend cooldown |
| `POST /api/auth/verify/phone/request` · `/verify/phone` | OTP screen | SMS via Twilio-compatible adapter (dev: logged + returned) |
| `POST /api/auth/verify/status` | OTP screen | remaining steps |
| `GET/PUT/DELETE /api/auth/profile` | Session/profile/Settings | |
| `PATCH /api/auth/password` | Settings → change password | replaces localStorage-only flow |
| `GET/PUT /api/auth/preferences` | Settings toggles | JSONB merge on `users.preferences` |

## Core flow (donor / hospital)

Same contract as before — create/open/respond/select/complete/cancel,
`nearby-donors?radius&limit`, `find-donors`, donation history. **New:**

| Endpoint | Used by |
|---|---|
| `POST /api/blood-requests/:id/tracking/start` | Donor journey start (DonateNavigate) |
| `POST /api/blood-requests/:id/tracking/position` | Donor position posts (WS fallback) |
| `GET /api/blood-requests/:id/tracking` | Hospital LiveTracking + donor progress (replaces DEMO_TRACKED) |
| `PATCH /api/blood-requests/:id/tracking/sharing` | Donor pause/resume sharing |
| `POST /api/blood-requests/:id/tracking/arrived` | Arrival confirmation (donor or hospital) |
| `WebSocket /ws?token=` | live positions/ETA push to `request:<id>` rooms; notification push to `user:<id>` |
| `GET /api/blood-requests/certificates/donor` | Donor certificates list |
| `GET /api/blood-requests/certificates/:donationId` | Certificate view/print |
| `GET /api/blood-requests/certificates/verify/:code` | Public verification (no auth) |

## Blood bank (replaces localStorage mocks)

`GET /api/blood-banks` (directory), `GET /api/blood-banks/me`,
`GET/POST /api/blood-banks/inventory`, `PATCH /inventory/:unitId`,
`GET /inventory/alerts`, `GET /inventory/expiring`, `GET /inventory/history`,
`PUT /inventory/settings`, `GET/POST /reservations`, `PATCH /reservations/:id`,
`GET/POST /inquiries`, `PATCH /inquiries/:id`, `GET/POST /transfers`,
`PATCH /transfers/:id`, `GET /:bankId/stock`, `POST /reservations` (hospital-side).

## Camps (replaces demo data)

`GET /api/camps?city&status&upcoming`, `POST /api/camps`, `PATCH /camps/:id`,
`POST/DELETE /camps/:id/register` (donor), `GET /camps/donor/registrations`,
`GET /camps/organizer/summary`, `GET /camps/organizer/report`,
`GET /camps/:id/registrations`, `POST /camps/:id/attendance`,
`POST /camps/:id/collections` (writes donation history + certificate eligibility).

## Admin (replaces demo moderation)

`GET /api/admin/users?q&role&status`, `PATCH /users/:id/status`,
`GET /facilities?status`, `PATCH /facilities/verify`,
`GET /reports`, `PATCH /reports/:id`, `GET /audit-logs`,
`POST /api/admin/file-report` (any role can file).

## Reports, insights, search

`GET /api/reports/hospital`, `GET /api/reports/blood-bank`,
`GET /api/insights/forecast?city`, `GET /api/insights/overview`,
`GET /api/search?q=` — all real SQL aggregations (cached 10–60 s).

## Demo fallback policy

Pages keep their `DemoNotice`-style banners only when a request fails
(network down / API not reachable). With the backend running, all data comes
from PostgreSQL through the endpoints above.
