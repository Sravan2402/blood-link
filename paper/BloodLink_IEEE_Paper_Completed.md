# BloodLink: A Full-Stack Role-Based Platform for Donor Matching and Emergency Blood Request Management

**Gajula Siri Chandana**
Department of Computer Science and Engineering
CVR College of Engineering
Ibrahimpatnam, Telangana, India
sirichandanagajula@gmail.com

**Sirasuvada Sravan Kumar**
Department of Computer Science and Engineering
CVR College of Engineering
Ibrahimpatnam, Telangana, India
sirasravankumar@gmail.com

## Abstract—Emergency treatment often depends on how quickly compatible blood can be arranged, yet the search for a willing donor is still carried out through phone calls, chat groups, and manually maintained lists that cannot weigh blood group, distance, and availability together. This paper presents BloodLink, a role-based web platform that carries an emergency blood request through its complete lifecycle—creation, donor discovery, donor responses, hospital selection, completion, and durable history—for five stakeholder roles: donor, hospital, blood bank, camp organizer, and administrator. Candidate donors are filtered by blood group, availability, and eligibility, measured by great-circle distance from stored profile coordinates, searched through progressively widening radii (2–20 km), and ordered by a transparent priority score; a composite geospatial index and a bounding-box pre-filter support the hot search path. Ephemeral state—short-TTL query caches, one-time passwords, session denylists, rate-limit windows, and notification fan-out—resides in an optional Redis layer, while PostgreSQL remains the sole durable store. On a 20,126-donor dataset, Autocannon tests at 1, 10, and 25 connections show a process-local cached nearby-donor endpoint (Redis disabled during testing) sustaining 990–1,664 requests per second with worst-trial P99 latency of 2–30 ms, versus 36.6–68.6 requests per second with the cache bypassed, and EXPLAIN ANALYZA places the indexed 2 km search at 6.6 ms median. The React client ships as a standalone demonstration artifact; no production deployment or trained predictive model is claimed.

## Keywords—Blood Donation, Emergency Blood Request, Donor Matching, Geospatial Search, Great-Circle Distance, Role-Based Access Control, Redis, PostgreSQL, REST API, Autocannon

## I. Introduction

Blood supports an extensive range of clinical activity, from trauma resuscitation and surgery to obstetric emergencies. When such needs arise unexpectedly, the speed with which a compatible and willing donor can be located becomes part of the quality of care itself. In routine practice, however, that search rarely runs through a coordinated system: hospital staff telephone acquaintances, broadcast messages in chat groups, and consult hand-maintained contact lists, so no single view exists of who is available, how near, how eligible, or how a given request is progressing.

Prior work has demonstrated that digital platforms can improve donor registration, communication, and search. What remains scarce is a single system that carries an emergency request through its entire life—creation, donor discovery, responses, selection, completion, and durable record keeping—while also serving the other parties that participate in blood availability: blood banks that hold stock, organizers who run donation camps, and administrators who govern the platform.

This paper describes BloodLink, which addresses that need. BloodLink assigns every authenticated user exactly one of five roles—donor, hospital, blood bank, camp organizer, or administrator—and presents each role with its own navigation, dashboard, and permitted actions. Matching runs on coordinates stored in donor and facility profiles; the system does not perform continuous background location tracking, and no trained machine-learning model is part of the deployed system. The principal contributions of this work are listed in Section III, and the experimental evaluation is designed to be reproducible: the benchmark harness, raw latency records, and query plans are retained alongside the code.

Section II reviews related work, Section III identifies the research gap and contributions, Section IV presents the proposed system, Section V details the system architecture, Section VI gives the matching methodology, Section VII describes the implementation and technology stack, Sections VIII and IX report the experimental setup and results, Section X discusses limitations and future work, and Section XI concludes.

## II. Literature Review and Related Work

A substantial body of research applies information technology to blood donation, addressing donor enrolment, communication, search, logistics, and forecasting. Six representative efforts are summarized below and contrasted with the present work.

**A. Mobile Cloud-Based Donation Frameworks.** Mostafa et al. [1] proposed a framework built on mobile cloud computing in which donor records and communication are maintained centrally, keeping donation data accessible and orderly. A central registry alone, however, does not resolve the urgent case, which additionally requires selecting donors for one specific request by compatibility, distance, and willingness at that moment.

**B. GPS-Based Donor Search.** Swetha and Bhavani [2] implemented a GPS-driven blood-bank system that locates compatible donors near a patient using nearest-neighbour selection over a centralized database, demonstrating the value of positional data for shrinking the search space when time is short. BloodLink retains the location principle but embeds it inside a complete request lifecycle, adds explicit availability and eligibility gates, and exposes its ranking formula rather than a black box.

**C. Mobile Donation Applications.** Li et al. [3] systematically reviewed 37 mobile blood-donation app studies and found that 44.1% focus on finding donors and blood centers—the dominant design pattern—while also reporting donor-finding latencies of roughly 145–500 ms for GPS/Haversine-based prototypes in their surveyed set. Emergency coordination, though, further demands persistent storage, authentication, authorization, request-state tracking, and historical records, all of which the present platform supplies, and their latencies were collected under different hardware and transport conditions and are not directly comparable to ours.

**D. Location-Aware Blood Logistics.** The Blood Hub system [4] studied location-aware delivery of blood between blood banks and hospitals. BloodLink addresses the complementary problem of matching individual donors to requesting facilities within one managed lifecycle that ends in a stored donation record.

**E. AI-Based Management and Forecasting.** An AI-based system presented at ICSSAS [5] applied deep neural networks on the MERN stack to forecast blood demand. The present platform concentrates on operational coordination; its demand view is a transparent moving-average heuristic, and a trained model remains future work (Section X).

**F. MERN-Based Donation Platforms.** Rakt Setu [6] is a MERN-stack platform with geospatial features for donor registration and emergency requests. BloodLink pursues a comparable goal with a PostgreSQL relational core, a stricter five-role access model, an explicit Redis-optional ephemeral layer, and a reproducible evaluation methodology.

**G. Summary.** Collectively, the reviewed systems establish that centralized donor data, location-based search, mobile and web delivery, and intelligent analysis each contribute to better coordination. What the literature largely treats separately—the request lifecycle, the participation of blood banks and camps, the separation of ephemeral from durable state, and measured rather than asserted performance—is combined and evaluated in the single system described here.

## III. Research Gap and Contributions

The reviewed work reveals several gaps that BloodLink is designed to close.

First, donor registration and donor search are frequently isolated features rather than stages of one managed emergency lifecycle that ends in a stored donation record. Second, distance narrows a candidate set but does not by itself order it; a transparent, auditable ranking is needed so a hospital can see why one candidate is offered first. Third, systems rarely document how ephemeral data—caches, one-time codes, rate-limit counters, revocation lists—is stored, expired, and reconciled with the relational core, which matters for both security and operations. Fourth, participants have genuinely different responsibilities, demanding role-based access control rather than a shared screen set. Fifth, an emergency application must be evaluated beyond functional correctness: response time, concurrent load, and query-plan behaviour all require measurement under stated conditions.

The principal contributions of this work are:

1. A unified, role-based web platform serving five stakeholder types from one codebase and one database, covering the full emergency-request lifecycle: creation, matching, donor response, hospital selection, completion, and history.
2. A two-path donor-discovery design: a bounded, index-served nearest-neighbour query for request fan-out, and a progressive-radius matching routine (2→5→10→15→20 km) with a published priority formula whose candidate matches are persisted for audit.
3. A Redis-optional ephemeral layer with explicitly documented operations and TTLs—hot-read caches, OTP codes, session denylist, rate-limit windows, and pub/sub fan-out—while PostgreSQL remains the single source of durable truth, including documented fail-open behaviour when Redis is unavailable.
4. A relational schema and index set tuned for the hot donor-search and request-listing queries, presented with its entity relationships and the exact indexes that serve each access path.
5. A reproducible evaluation: an Autocannon concurrency sweep, EXPLAIN (ANALYZE, BUFFERS) query plans, and controlled before/after ablations of both the result cache and the geospatial index on a 20,126-donor dataset, with raw records retained.

## IV. Proposed System

BloodLink is a central, web-based platform in which every participant interacts through a role-specific portal backed by shared services for requests, matching, inventory, camps, notifications, and governance.

### A. Roles and Lifecycle

Five roles are supported, each with a dedicated dashboard and navigation set. **Donors** maintain a profile with blood group and stored location, control an availability toggle, receive nearby emergency requests, respond, and review their donation history and certificates. **Hospitals** create emergency requests, track them through their lifecycle, compare responding donors, and record completions. **Blood banks** manage component-wise stock with expiry classification, reservations, and movement history. **Camp organizers** create camps, manage registrations and attendance, and record collections. **Administrators** verify facilities, monitor requests and donations, moderate reported content, and inspect audit logs.

The end-to-end workflow is shown in Fig. 1. A request moves through the explicit states OPEN → MATCHED → COMPLETED (or CANCELLED); each transition emits typed in-app notifications, mirrored to connected clients over WebSocket rooms.

![Fig. 1. BloodLink end-to-end emergency request workflow: request, matching, donor response, hospital selection, completion, and history.](figs/workflow.png)

### B. Supporting Subsystems

**Notifications.** Every lifecycle transition writes an in-app notification record and mirrors it to WebSocket rooms. An out-of-app escalation layer carries urgent events beyond the screen—Web Push through the browser push service, SMS and email through pluggable adapters, with development transports logging messages when credentials are absent—under urgency-keyed routing, night-time quiet hours for non-critical SMS, and a per-recipient/channel/event deduplication journal that makes scheduler re-runs idempotent. A daily scheduler adds pull-side outreach: re-engagement for inactive donors, 90-day eligibility reminders, camp reminders, and inventory-expiry alerts.

**Inventory.** Blood banks hold stock per blood group and per component (whole blood, packed cells, platelets, plasma). Add, update, and clear operations append movement records—collected, issued, or expired—so stock reflects an auditable history. Thresholds classify groups into critical and low bands, an expiry view lists units by remaining shelf life with issue-first and discard actions, and reservations hold units for specific hospitals until confirmed or lapsed.

**Camps.** Organizers create camps with capacity and schedule; donors register while seats remain; on camp day attendance is marked and completed donations are recorded, feeding both camp analytics and the platform-wide donation monitor.

**Governance.** Facilities register an ABDM Health Facility Registry identifier (hospitals) or a Drugs-and-Cosmetics licence number (blood banks). Administrators record the verification source—registry match, eRaktKosh licence check, or manual document review—in an audit trail, and unverified facilities are hard-blocked from creating requests. Administrators also moderate reported requests and reported accounts and review audit entries recording actor, action, target, time, and source address.

**Certificates and reporting.** Completed donations can be certified; each certificate carries a public verification code that resolves to first name and blood group only, without exposing personal contact data. Analytics dashboards present request volumes, outcomes, and donation trends, and every tabular report exports as CSV, an Excel-compatible workbook, or a print-formatted document.

## V. System Architecture

The architecture retains a conventional three-tier separation, shown in Fig. 2.

![Fig. 2. BloodLink system architecture: the React presentation layer talks to the Node.js/Express application layer over authenticated JSON, which reads from PostgreSQL for durable state and Redis for TTL-bound ephemeral state.](figs/architecture.png)

**Presentation layer.** The client is a React.js single-page application built with Vite, rendering a public site, authentication pages, and five role portals behind a hash router with role-aware route guards. It attaches JWTs through an Axios interceptor and ships as an installable Progressive Web App whose service worker caches the application shell for offline access without caching live API traffic. The client is delivered as a standalone front-end artifact: sessions persist in localStorage, and a self-contained demo mode keeps the interface explorable when no backend is reachable. The experiments in this paper exercise the REST API directly; browser-level integration testing is not part of this study, and no deployed production integration is claimed.

**Application layer.** A Node.js and Express.js service exposes the REST API alongside a WebSocket endpoint. It enforces authentication (JWT plus dual-channel OTP verification) and role authorization, manages the blood-request lifecycle, runs both donor-discovery paths (Section VI), records donations, serves dashboards and analytics, dispatches notifications through the escalation ladder, and runs scheduled outreach jobs. Rate limiting, hot-read caching, and room fan-out delegate to Redis when configured and to in-process equivalents otherwise; WebSocket rooms relay over a single Redis pub/sub channel in clustered deployments, so no sticky sessions are required.

**Data layer.** PostgreSQL holds all durable state—users, role profiles, requests, responses, matches, donations, notifications, camps, inventory, and audit records—under versioned migrations. Redis holds only ephemeral, regenerable state with explicit TTLs (Section VII-C); nothing in Redis is the sole copy of any durable fact, and the entire stack runs without Redis by falling back to in-process equivalents, at the cost of cluster-shared behaviour.

## VI. Methodology

### A. Request Creation and the Two Discovery Paths

A hospital request carries the blood group, units, patient particulars, urgency (low to critical), a required-before timestamp, and the facility's stored location (city plus latitude and longitude). Emergency mode presets urgency to critical; new requests begin OPEN.

Creation triggers the first discovery path: a bounded nearest-neighbour query that filters donors by blood group, city, availability, and eligibility, restricts them to a latitude/longitude bounding box around the facility, computes exact great-circle distance, orders ascending, and returns at most 100 donors for notification fan-out. The second path, the progressive matching routine invoked on demand, is the algorithm detailed below.

### B. Stepwise Matching Algorithm

1. **Hospital creates an emergency request** with blood group, units, urgency, deadline, and facility location.
2. **Blood-group filter:** the system selects donors whose profile blood group equals the requested group.
3. **Availability and eligibility filter:** candidates must have `available_for_requests` and `eligibility_status` set and non-null stored coordinates; recency of donation is surfaced to the hospital for human judgement but is not an automated score term.
4. **Great-circle distance:** for every surviving candidate, the geographical distance between the hospital and the donor is calculated in SQL using the spherical law-of-cosines formula based on their stored latitude and longitude coordinates; the calculated distance identifies donors within the specified search radius:

d = 6371 · acos( cos φ1 · cos φ2 · cos Δλ + sin φ1 · sin φ2 )  (1)

where 6371 is Earth's radius in kilometres, φ denotes latitude, λ denotes longitude, and Δλ is the longitude difference. The arccosine argument is clamped to [−1, 1] for numerical safety; this form is mathematically equivalent to the Haversine formula on a sphere. Coordinates are stored in the profile and updated explicitly by the donor (optionally with the browser's geolocation at that moment); there is no continuous background tracking.

5. **Progressive radii:** the search walks the radius ladder [2, 5, 10, 15, 20] km and stops at the first ring that yields at least one candidate, so nearer donors are preferred while coverage remains achievable for scarce groups.
6. **Prioritization:** each candidate receives a published, deterministic score:

PriorityScore(d) = 100 − 5 · distance_km(d) + δ(d),  δ(d) = +20 if no recent alcohol, else −20  (2)

Availability and eligibility are pre-filters, not score terms; the score depends only on distance and the recent-alcohol flag, is sorted descending, and is persisted to `blood_request_matches` together with the ring radius, giving an auditable record of what the algorithm offered and when.
7. **Display to the hospital:** the ranked candidates, with distance, score, and profile facts, are returned to the requesting facility, which compares responders and selects one.

The complete routine is given as pseudocode below.

```text
function findDonorsProgressively(req):   // req: group, lat, lng
  radii = [2, 5, 10, 15, 20]            // km, progressive
  for radius in radii:
    // steps 2-3: group, availability,
    // eligibility, non-null coordinates
    D = SELECT donors WHERE blood_group
          = req.blood_group
          AND available AND eligible
          AND lat NOT NULL AND lng NOT NULL
    // step 4: great-circle distance (1)
    compute distance_km for each d in D
    keep d where distance_km <= radius   // step 5
    if D is empty: continue
    // step 6: priority score (2)
    for d in D:
      d.score = 100 - 5 * distance_km(d)
        + (recentAlcohol(d) ? -20 : +20)
    sort D by score descending
    persist blood_request_matches(req, D,
                                  radius)
    return (radius, D)       // first non-empty
  return (20 km, empty)      // none within 20
```

### C. Response, Selection, and Completion

A donor's response is stored against the request and donor with states ACCEPTED_BY_DONOR, SELECTED_BY_HOSPITAL, or REJECTED_BY_HOSPITAL. The hospital reviews responders—optionally side by side—and selects one; the request becomes MATCHED. Completion records the donation against donor, hospital, and request in `donation_history`, moves the request to COMPLETED, and notifies both parties. Cancellation is an explicit hospital action. Matching is decision support: clinical screening remains the responsibility of qualified staff, and BloodLink performs no automated medical judgement.

## VII. Implementation and Technology Stack

### A. Technology Stack

Table I lists the technologies used in the implementation.

**TABLE I — BloodLink Technology Stack**

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite, hash router, Axios JWT client, PWA shell |
| Backend runtime | Node.js 22 + Express 5.2 |
| Database | PostgreSQL 19; 12 idempotent SQL migrations |
| Ephemeral store | Redis (optional) via ioredis; in-process LRU fallback |
| Realtime | WebSocket (`ws`) rooms for notification fan-out; REST fallback |
| Authentication | JWT (4 h) + bcrypt + dual-channel OTP (email/SMS adapters) |
| Authorization | Role-based middleware over five roles |
| API | REST, 93 business endpoints, JSON |
| Distance search | SQL great-circle on a 6371 km sphere |
| Load testing | Autocannon 9.0 |
| Query analysis | EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) |
| Regression | 76-check API suite against live PostgreSQL |

### B. Database Design

The schema is organized around a central `users` table with one-to-one role profiles (`donors`, `hospitals`, `blood_banks`, `camp_organizers`) and transactional entities; Fig. 3 shows the core entities and relationships. A hospital's requests cascade with the hospital, responses and matches cascade with both request and donor, `donation_history` keeps the request link nullable so camp donations survive without one, and notifications reference users directly with a soft request link. Fifty-plus indexes serve the hot paths; the ones that matter for matching are `idx_donor_geo (blood_group, available_for_requests, eligibility_status, latitude, longitude)`, which drives the bounding-box pre-filter before any trigonometry executes, and `idx_donor_city`, which serves the same-city fan-out predicate. Listing paths use `idx_request_status_created (status, created_at DESC)` and `idx_request_hospital`; response and match tables index both foreign keys; notification feeds use `idx_notification_user (user_id, is_read, created_at DESC)`; donation history indexes donor, hospital, and time.

![Fig. 3. Core database design: entity relationships among users, donors, hospitals, blood requests, responses, matches, donation history, and notifications, with the indexes that serve each hot access path.](figs/er.png)

### C. Redis: Ephemeral Operations with Explicit TTLs

Redis is optional (`REDIS_URL`); when it is absent, the caches and OTP operations below use in-process equivalents (a local LRU and an in-process code map), and session revocation falls back to a database status recheck, so a single instance needs no external service. Table II summarizes the implemented operations—only these run on Redis today.

**TABLE II — Implemented Redis Operations**

| Surface | Redis structure | TTL |
|---|---|---|
| Hot-read cache | JSON string (GET/SET/DEL) | 5–60 s by surface |
| OTP code | JSON {codeHash, attempts, target} | 300 s; deleted on success |
| OTP resend cooldown | `SET NX` flag | 60 s |
| Session denylist | string flag per user | 14,400 s (= JWT lifetime) |
| Rate-limit window | sorted set (ZREMRANGEBYSCORE/ZADD/ZCARD) | window; `PEXPIRE` |
| Room fan-out | pub/sub channel `bl:rooms:all` | none (ephemeral) |

The hot-read cache is two-tier: a process-local LRU fronts Redis, which fronts the SQL loader; surfaces and TTLs are nearby/open requests and reports 10 s, search and camps 30 s, inventory 5 s, insights 15 s, forecast 60 s. Writes invalidate by key prefix—locally and in Redis via SCAN/DEL—so stale rankings are not served after a state change. OTP codes are JSON objects holding a hash of the code, the attempt count, and the target channel; they expire after five minutes, are decremented atomically, and are deleted on successful verification—codes never enter PostgreSQL (migration 012 dropped the table; only `email_verified`/`phone_verified` flags persist). The session denylist lets a suspended user or a password change revoke a still-valid 4-hour JWT immediately. Rate limiting prunes, records, counts, and expires a sorted-set window per identity. Pub/sub carries room envelopes for cross-node notification fan-out; messages are not persisted.

Redis and PostgreSQL are complementary, not redundant: PostgreSQL owns every durable fact (requests, responses, matches, donations, audit), while Redis owns only regenerable or counter-like state that is safe to lose. One honest caveat: the rate-limit and denylist helpers fail open on Redis errors, so a Redis outage temporarily weakens—rather than blocks—those controls; clustered deployments should treat this as an availability-over-strength trade-off.

### D. Authentication and API Surface

Registration hashes passwords with bcrypt, requires OTP verification of both email and mobile before first login, and issues a signed JWT with a four-hour expiry. Every protected route validates the token and rechecks session validity—the denylist above, or a direct database status recheck when Redis is off—before the caller's role gates the operation. The API comprises 93 business endpoints (94 registered routes, one of which is a test route) across nine route modules: authentication and profile; blood requests with creation fan-out, bounded nearby search, progressive matching, responses, selection, completion, and history; inventory and transfers; hospital-to-hospital requests; camps; administration and moderation; notifications; search, reports, and insights. A 76-check API regression suite exercises these paths against a live PostgreSQL deployment.

## VIII. Experimental Setup and Evaluation

**Environment.** Measurements ran on a host with 2 logical CPUs (Intel Xeon 2.60 GHz), 3.85 GiB RAM, and Linux 6.1.158 (x86-64), running Node.js v22.22.3, Express 5.2.1, PostgreSQL 19.0, and Autocannon 9.0.0. Application, database, and load generator were colocated on that single host over loopback HTTP/1.1 without TLS. Redis was disabled (`REDIS_URL=false`), so the cache tier under test is the process-local LRU that fronts Redis in deployment; cluster-shared Redis caching was not measured. Global rate limiting and the daily scheduler were disabled to isolate application cost.

**Dataset.** The database held 20,126 synthetic donor profiles—single blood group (O+), single city, all eligible—joined to 20,217 user rows. This distribution is deliberately simple and is not representative of multi-group, multi-city production data; Section X returns to this constraint.

**Procedure.** For each endpoint and concurrency level (1, 10, 25 connections; pipelining 1), Autocannon ran three 5-second trials; tables report the mean of the three trials for throughput and average latency, the worst trial's P99, and the maximum latency observed across trials. Every request carried a short-lived JWT signed for an existing verified hospital user; token issuance is excluded from the measured path, while the per-request active-user database recheck remains in it. The nearby-donor endpoint (radius 20 km, limit 100) was pre-warmed before each trial with an identical query, so cached trials serve a repeated query—the hospital refresh pattern the cache exists for. A test-only preload that bypasses the cache accessor produced the uncached ablation with all other middleware identical. Across all 27 trials there were zero transport errors, timeouts, or non-2xx responses.

**Query analysis.** The exact service SQL—the same text the API executes—was run under `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` three times at radius 2 km and 20 km. A controlled index ablation repeated the runs with `enable_indexscan` and `enable_bitmapscan` toggled off, isolating the composite index's contribution on identical data and text.

## IX. Results and Discussion

### A. API Performance

Table III reports the load results. The root endpoint, which performs authentication but no donor query, establishes an application-layer floor of 3,496–4,116 requests/s with single-digit average latency. The nearby-donor endpoint tells the cache story: bypassed, it sustains only 36.6 requests/s at one connection—average latency 26.7 ms, closely tracking the ~29 ms SQL execution—and saturates near 69 requests/s as concurrency queues behind per-request database time; enabled, the same endpoint serves 990–1,664 requests/s, a 22–27× throughput gain, and worst-trial P99 falls from 545 ms to 30 ms at 25 connections. The ablation isolates the cache as the single decisive lever for repeated searches: response shaping and ranking are computed once, then served from JSON. For context, a systematic review of mobile donor-finding prototypes reports search latencies of roughly 145–500 ms [3]; those figures traversed mobile networks and full application stacks, so the comparison is indicative only, but it situates BloodLink's sub-30 ms cached API responses—and even its uncached ~27 ms loopback responses—at the favourable end of reported practice.

**TABLE III — API Throughput and Latency (mean of 3 × 5 s trials)**

| Endpoint | Conns | req/s | Avg (ms) | P99 (ms) | Max (ms) |
|---|---|---|---|---|---|
| root | 1 | 3,496 | 0.03 | 1 | 20 |
| root | 10 | 4,065 | 2.08 | 9 | 18 |
| root | 25 | 4,116 | 5.68 | 14 | 76 |
| nearby (cache on) | 1 | 990 | 0.33 | 2 | 17 |
| nearby (cache on) | 10 | 1,578 | 5.83 | 15 | 46 |
| nearby (cache on) | 25 | 1,664 | 14.52 | 30 | 149 |
| nearby (cache bypassed) | 1 | 36.6 | 26.70 | 47 | 54 |
| nearby (cache bypassed) | 10 | 70.1 | 140.10 | 207 | 225 |
| nearby (cache bypassed) | 25 | 68.6 | 351.70 | 545 | 644 |

### B. Query Plans and the Index Ablation

Table IV summarizes EXPLAIN ANALYZE medians. At 2 km the bounding box is selective—the composite index `idx_donor_geo` returns 3,078 bitmap keys, the heap scan yields 2,508 rows after the city and exact-cutoff filter removes 570, and execution lands at 6.6–6.9 ms. Forcing the index off raises the same query to 8.3 ms, a 17% penalty paid as a full scan of 20,126 donors: a real but modest win, because the joined `users` table is scanned either way. At 20 km the planner correctly abandons the index—the box spans essentially the whole single-city dataset, so a sequential scan of 20,126 donor rows plus 20,217 user rows costs 25–29 ms and an index would add overhead without selectivity. The ablation confirms the planner: index off changes nothing at 20 km (25.2 vs. 26.5 ms). Two lessons follow: the index pays precisely when the radius is selective relative to the data, and the synthetic single-city dataset makes wide radii non-selective by construction—a limitation of this evaluation, not of the design.

**TABLE IV — EXPLAIN ANALYZE Medians (service SQL, 3 trials)**

| Query | Median (ms) | Plan shape |
|---|---|---|
| 2 km, index on | 6.9 | Bitmap Index Scan `idx_donor_geo` → hash join |
| 2 km, index off | 8.3 | Seq Scan `donors` (20,126 rows) → hash join |
| 20 km, index on | 26.5 | Seq Scan `donors` + Seq Scan `users` |
| 20 km, index off | 25.2 | Seq Scan `donors` + Seq Scan `users` |

The benchmark run's own plans independently reproduced these figures (6.6 ms at 2 km with a bitmap plan; 29.2 ms at 20 km with planning time below 0.6 ms, all buffers warm with zero disk reads), so the numbers are stable across runs.

### C. The Historical ~60 ms Observation

Project records from an earlier development stage put this query family—donors filtered by blood group and location, with great-circle distance computed in SQL—at approximately 60 ms in the development test environment, described there as an unindexed baseline whose plan was dominated by scanning the donor table rather than using the composite geospatial index. Neither the plan output nor the dataset and buffer state of that run was retained, so the figure is reported here only as historical context: it illustrates the cost shape of an unindexed scan over the candidate set, but it is not comparable to the controlled measurements above, and no speedup ratio is claimed from it. The defensible before/after evidence is Table IV's paired index ablation and Table III's paired cache ablation—same SQL and dataset, one factor toggled.

## X. Limitations and Future Work

**Limitations.** Several constraints bound these results. The dataset is synthetic and homogeneous—all 20,126 donors are O+ in one city—so wide-radius non-selectivity and bitmap effectiveness are properties of this data; diverse multi-city distributions must be re-measured. Tests ran on loopback with application, database, and load generator on one small host, without TLS or network jitter, and with Redis disabled; these figures are not production capacity estimates, and cluster-shared Redis caching was not benchmarked. The frontend is a standalone demonstration client, and evaluation covers the API, not browser-integrated flows. Matching is decision support over profile flags: it cannot verify a donor's true availability or fitness to donate, performs no clinical screening, and ranks within a single blood group only—no cross-group compatibility matrix is modelled. The priority score uses distance and one self-declared flag; it has not been validated against real response outcomes. Security controls degrade fail-open during Redis outages (Section VII-C). SMS and email delivery require production gateway credentials and registered templates. There is no automated request expiry (stale OPEN requests are closed manually), no QR encoding for certificates (verification is by code), no automated backup/restore tooling bundled with the system, and only heuristic demand estimates—none of these is claimed as a completed feature.

**Future Work.** Realistic next steps, in priority order: re-run the evaluation on multi-group, multi-city datasets with a PostGIS-backed spatial index to replace bounding-box pre-filtering; validate the priority score against observed donor-response data and, once longitudinal demand accumulates, train an XGBoost forecasting/ranking model as already scoped in the project's ML roadmap; redesign rate limiting and denylisting to fail closed or quorum-backed for clustered deployments; add automatic stale-request expiry, QR codes for certificates, and scheduled PostgreSQL backups with restore drills; conduct a usability study with hospital and donor users; and integrate production messaging gateways. Native background location is deliberately out of scope for the web platform.

## XI. Conclusion

This paper presented BloodLink, a role-based web platform that coordinates emergency blood requests across donors, hospitals, blood banks, camp organizers, and administrators. The system unifies request management with a two-path donor-discovery design—bounded index-served fan-out and a progressive-radius matching routine with a published priority formula and persisted match records—alongside inventory with component and expiry control, camp management, a multi-channel notification ladder, certificate verification, governance with admin-recorded facility verification and content moderation, and analytics with three export formats. Ephemeral state lives in an optional, TTL-explicit Redis layer while PostgreSQL remains the sole durable store; security rests on JWT authentication, dual-channel OTP verification, bcrypt hashing, role-based authorization, and an immediate session denylist.

The evaluation shows a backend that sustains the tested concurrency with single-digit-to-30 ms tail latencies on the cached matching endpoint—990–1,664 requests/s versus 36.6–68.6 with the cache bypassed—and a matching query that executes in 6.6 ms through the composite geospatial index at selective radii, with planner behaviour and index contributions verified by controlled ablation rather than asserted. All figures derive from a colocated loopback test environment on synthetic data and should be read as a measured baseline, not production capacity.

Future work targets multi-city re-evaluation with spatial indexing, outcome-validated ranking with a trained forecast model, fail-closed distributed controls, and the operational hardening items listed in Section X. BloodLink thereby demonstrates a structured, documented, and reproducibly measured foundation for coordinating emergency blood donation.

## References

[1] A. M. Mostafa, A. E. Youssef, and G. Alshorbagy, "A framework for a smart social blood donation system based on mobile cloud computing," Health Informatics—An International Journal, vol. 3, no. 4, pp. 1–10, 2014.

[2] K. Swetha and V. Bhavani, "Smart blood bank management based on GPS," International Journal of Food and Nutritional Sciences, vol. 8, no. 2, pp. 434–442, 2019.

[3] L. Li, M. Valero, R. Keyser, A. M. Ukuku, and D. Zheng, "Mobile applications for encouraging blood donation: A systematic review and case study," Digital Health, vol. 9, 2023, doi: 10.1177/20552076231203603.

[4] S. K. Singh, "Blood hub: Blood delivery management system," 2023.

[5] AI-based blood donation management system, in Proc. ICSSAS, 2023.

[6] Rakt Setu: A MERN-based blood donation platform, 2024.
