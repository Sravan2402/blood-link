# BloodLink: A Full-Stack Role-Based Platform for Emergency Blood Request Management, Geospatial Donor Matching, and Live Donation Tracking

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

## Abstract—Emergency treatment often depends on how quickly compatible blood can be arranged, yet the search for a willing donor is still carried out through phone calls, chat groups, and manually maintained lists. These informal channels make it difficult to weigh blood group, distance, availability, and donation history together, and they leave hospitals without a dependable view of where a request stands. This paper presents the completed BloodLink platform, a full-stack web application that coordinates emergency blood requests across five user roles: donor, hospital, blood bank, camp organizer, and administrator. Hospitals raise structured requests specifying blood group, units, patient details, urgency, deadline, and location; candidate donors are filtered by compatibility and proximity computed with the Haversine formula, expanded through a progressive search radius, and ordered by a weighted priority score. After selection, live tracking streams the donor's position, remaining distance, and estimated arrival to the hospital over a WebSocket channel with a REST polling fallback, until arrival is confirmed. The platform further provides blood bank inventory control with component-wise stock, expiry classification, FIFO reservations, and inter-bank transfers; camp management with registration, attendance, and recorded collections; a notification center backed by an out-of-app escalation path—Web Push delivered while the application is closed, SMS, and email—keyed by request urgency under a deduplication journal and night-time quiet hours, plus a daily scheduler for re-engagement, 90-day eligibility, camp, and inventory-expiry outreach; facility verification backed by the ABDM Health Facility Registry with a hard gate on request creation, donation certificates with public verification; and analytics with CSV, Excel, and PDF export—delivered as an installable Progressive Web App whose service worker provides offline shell access and deep-linked notifications. The system is implemented with React.js, Node.js with Express.js, and PostgreSQL, secured by JSON Web Token authentication, bcrypt hashing, dual-channel OTP verification, and role-based access control, with rate limiting, hot-read caching, instant session revocation, and WebSocket fan-out encapsulated behind a Redis-optional layer. A 178-item functional master list across twelve categories is fully implemented and verified by a 76-check automated end-to-end regression suite, and load testing of the 93-endpoint REST API over a 20,038-donor database—together with EXPLAIN analysis showing a 2.04 ms geospatial matching query at that scale and a result cache lifting the matching endpoint from 38 to 1,152 requests per second under repeated queries—establishes the performance baseline of the completed system.

## Keywords—Blood Donation, Emergency Blood Request, Donor Matching, Geospatial Search, Haversine Distance, Live Location Tracking, WebSocket, Web Push Notification, Role-Based Access Control, Inventory Management, PostgreSQL, Redis, REST API

## I. INTRODUCTION

Blood supports an extensive range of clinical activity, from trauma resuscitation and surgery to obstetric emergencies. When such needs arise unexpectedly, the speed with which a compatible and willing donor can be located becomes part of the quality of care itself. In routine practice, however, that search rarely runs through a coordinated system: hospital staff telephone acquaintances, broadcast messages in chat groups, and consult hand-maintained contact lists, so no single view exists of who is available, how near, how eligible, or how a given request is progressing.

Prior work has demonstrated that digital platforms can improve donor registration, communication, and search. What remains scarce is a single system that carries an emergency request through its entire life—creation, donor discovery, responses, selection, physical travel of the donor to the facility, completion, and durable record keeping—while also serving the other parties that participate in blood availability: blood banks that hold stock, organizers who run donation camps, and administrators who govern the platform.

This paper describes the completed BloodLink system, which addresses that need. BloodLink assigns every authenticated user exactly one of five roles—donor, hospital, blood bank, camp organizer, or administrator—and presents each role with its own navigation, dashboard, and permitted actions. The principal contributions of this work are:

1. A unified, role-based web platform that serves five distinct stakeholder types from one codebase and one database.
2. An end-to-end emergency request lifecycle covering creation, geospatial donor discovery, donor responses, hospital selection, live travel tracking, completion, and history.
3. Location-aware donor matching based on stored coordinates, the Haversine distance, a progressively widening search radius, a weighted priority score, and a composite geospatial index verified at a 20,000-donor scale.
4. A live tracking subsystem that, once a donor is selected and consents, conveys the donor's position, remaining distance, and estimated arrival to the hospital over WebSocket, with turn-by-turn guidance for the donor.
5. Blood bank inventory management with blood-group and component views, expiry classification, low-stock alerts, reservations, and a full movement history.
6. Donation camp management spanning camp creation, donor registration, attendance, and recorded collections.
7. A notification center extended by an out-of-app escalation layer—Web Push while the application is closed, SMS, and email—under urgency-keyed control, quiet hours, and a deduplication journal, plus daily scheduled outreach.
8. Donor-facing record features, including donation statistics and a printable certificate of donation with public verification.
9. Administrative governance with facility verification, request and donation monitoring, reported-content moderation, and audit logs.
10. Reporting utilities that export analytics as CSV, Excel-compatible files, and print-ready PDF documents.
11. A security model built on JSON Web Tokens, dual-channel OTP verification with Redis-stored codes, bcrypt password hashing, instant session revocation, and route-level role authorization, with a Redis-optional scalability layer.
12. An evaluation comprising functional coverage of a 178-item master list, a 74-check automated regression suite, REST API load tests, and PostgreSQL query analysis.

Section II reviews related work, Section III identifies the research gaps, Section IV presents the proposed system, Section V details the methodology, Section VI describes the implementation, Section VII reports the experimental evaluation, Section VIII discusses the results, and Section IX concludes.

## II. LITERATURE REVIEW AND RELATED WORK

A substantial body of research applies information technology to blood donation, addressing donor enrolment, communication, search, logistics, and forecasting. Six representative efforts are summarized below and contrasted with the present work.

**A. Mobile Cloud-Based Donation Frameworks.** Mostafa et al. [1] proposed a framework built on mobile cloud computing in which donor records and communication are maintained centrally, keeping donation data accessible and orderly. A central registry alone, however, does not resolve the urgent case, which additionally requires selecting donors for one specific request by compatibility, distance, and willingness at that moment.

**B. GPS-Based Donor Search.** Swetha and Bhavani [2] implemented a GPS-driven search tool that locates compatible donors near a patient, demonstrating the value of positional data for shrinking the search space when time is short. BloodLink retains the location principle but embeds it inside a complete request lifecycle and augments raw distance with eligibility, availability, and donation-recency factors.

**C. Mobile Donation Applications.** Li et al. [3] surveyed mobile blood donation applications and observed that mobile technology, location services, and notifications raise participation. Emergency coordination, though, further demands persistent storage, authentication, authorization, request-state tracking, and historical records, all of which the present platform supplies.

**D. Location-Aware Blood Logistics.** The Blood Hub system [4] studied location-aware delivery of blood between blood banks and hospitals. BloodLink addresses the complementary problem of matching individual donors to requesting facilities and adds the physical coordination of the chosen donor's journey to the facility through live tracking.

**E. AI-Based Management and Forecasting.** An AI-based system presented at ICSSAS [5] applied deep neural networks on the MERN stack to forecast blood demand. The present platform concentrates on operational coordination; a heuristic forecasting service is included and a trained model remains future work.

**F. MERN-Based Donation Platforms.** Rakt Setu [6] is a MERN-stack platform with geospatial features for donor registration and emergency requests. BloodLink pursues a comparable goal with a PostgreSQL relational core, a stricter five-role access model, and a broader functional scope that includes inventory, camps, certificates, outreach scheduling, and reporting.

**G. Summary.** Collectively, the reviewed systems establish that centralized donor data, location-based search, mobile and web delivery, and intelligent analysis each contribute to better coordination. What the literature largely treats separately—the request lifecycle, the participation of blood banks and camps, the physical journey of the selected donor, out-of-app escalation, and platform governance—is combined in the single system described here.

## III. RESEARCH GAP

The reviewed work reveals several gaps that the completed BloodLink platform is designed to close.

First, donor registration and donor search are frequently isolated features rather than stages of one managed emergency lifecycle that ends in a stored donation record.

Second, distance narrows a candidate set but does not by itself order it; availability, time elapsed since the last donation, and other profile attributes materially change who should be contacted first.

Third, discovering a donor is only the middle of the coordination problem. Hospitals must receive responses, compare candidates, select one, and then wait for that person to physically arrive—a phase that earlier systems leave unmanaged and unobserved.

Fourth, blood availability is not held by hospitals alone. Blood banks maintain component-wise stock with strict expiry behaviour, and hospitals exchange blood among themselves; neither inventory control nor inter-facility transfer appears in most donor-search systems.

Fifth, donation camps recruit donors at scale, yet camp organization—creation, registration, attendance, and recorded collections—is seldom integrated with the platform that handles requests.

Sixth, participants have genuinely different responsibilities, demanding role-based access control rather than a shared screen set.

Seventh, finished donations should remain on record both for the donor, as recognition such as certificates and personal statistics, and for the platform, as monitored activity and audit trails.

Finally, reaching donors who are not currently using the application requires channels beyond the screen—an escalation concern absent from the reviewed systems—and an emergency application must equally be evaluated beyond functional correctness: response time, concurrent load, and query behaviour all require measurement.

## IV. PROPOSED SYSTEM

BloodLink is a central, web-based platform in which every participant interacts through a role-specific portal backed by shared services for requests, matching, tracking, inventory, camps, notifications, and governance.

### A. System Architecture

The architecture retains a conventional three-layer separation:

Presentation Layer → Application Layer → Data Layer

The presentation layer is a React.js single-page application. It renders a public website for prospective donors and partners, authentication pages, and five role portals. Navigation is role-aware: the sidebar, mobile bottom bar, and available pages are generated from the authenticated role, and protected routes redirect a user who attempts to reach another role's pages.

The application layer is a Node.js and Express.js service exposing a REST API alongside a WebSocket endpoint for real-time journey and notification events. It enforces authentication (JWT plus dual-channel OTP verification) and role authorization, manages blood requests and their lifecycle, performs geospatial donor matching, records donations, serves dashboards and analytics, dispatches in-app and out-of-app notifications through an urgency-keyed escalation layer, and runs scheduled outreach jobs; rate limiting, caching, and WebSocket fan-out delegate to Redis when configured and to in-process equivalents otherwise.

The data layer is PostgreSQL. It holds users and role profiles, blood requests, donor responses, matching records, donation history, notifications, camp and registration records, inventory and reservation data, and audit logs.

### B. Role Model and Portals

Five roles are supported, each with a dedicated dashboard and navigation set.

**Donor.** Maintains a profile with blood group and location, controls an availability toggle, receives nearby emergency requests, responds, follows a live route after selection, views statistics, prints certificates, registers for camps, and configures medical information, reminders, and privacy settings.

**Hospital.** Creates emergency blood requests individually or in emergency mode with urgency preset to critical; tracks each request through a four-stage lifecycle view; compares responding donors side by side; watches the selected donor's live journey on a map with distance, ETA, and progress; manages transfers and peer-to-peer hospital requests; and consults analytics and exports reports.

**Blood Bank.** Manages blood-group inventory with add, update, and clear operations; receives low-stock alerts; classifies units by expiry horizon and issues the earliest-expiring stock first; manages components—whole blood, packed cells, platelets, plasma—each with its own shelf life; holds reservations; answers inquiries; records every stock movement in an auditable history; and reviews operational reports.

**Camp Organizer.** Creates camps with capacity and schedule, tracks registrations and available seats, marks attendance, records completed donations, and reviews camp reports.

**Administrator.** Oversees users, donors, hospitals, and blood banks; verifies facilities; monitors blood requests and donations platform-wide; moderates reported requests and reported users; inspects audit logs; and manages platform settings.

### C. Extended Request Lifecycle

The lifecycle is extended with a tracked physical phase:

Create Request → Find Potential Donors → Donor Response → Hospital Selection → Live Journey Tracking → Arrival Confirmation → Complete Request → Record Donation History → Certificate Availability

The tracked phase is the substantive addition: between selection and completion, the platform no longer waits silently but represents the donor's approach to the hospital.

### D. Live Donation Tracking Subsystem

When a hospital selects a donor, a tracking view becomes available to both parties. The donor's client obtains positional fixes from the browser geolocation interface where permitted, or from saved coordinates otherwise. Position updates reach the hospital in real time over a WebSocket channel authenticated by the same JWT and scoped to the request's room, with a REST polling resource as a fallback; both paths read the same server-side journey record, so the two clients cannot disagree. The hospital's client renders the position on a self-contained vector street map with remaining distance, estimated arrival, a progress percentage, and the last-update timestamp, and a journey timeline marks acceptance, departure, the halfway point, and arrival. The donor sees the destination, route, and turn-by-turn guidance, and may confirm arrival explicitly, which stops sharing and notifies the hospital. Sharing is scoped to the single journey and ends automatically at arrival, reflecting the platform's data-minimization posture.

### E. Notification Subsystem

A persistent notification center serves every role. Events such as new matching requests, donor responses, selections, completions, and camp reminders generate notification records with type, message, read state, and timestamp; in-app records are mirrored to connected clients over WebSocket rooms. A bell control in the top navigation exposes the unread count and a dropdown of recent items; the full center lists history with mark-as-read and mark-all-as-read actions. Preferences distinguish categories—new requests, donor responses, camp reminders, transfers, coordination, and system updates—and delivery channels, with independent switches for in-app, email, and SMS delivery.

Because in-app and WebSocket delivery reach only users who are currently using the application, an out-of-app escalation layer carries events to the device and network level: Web Push notifications authorized once per device through the browser's push service arrive on the lock screen while the application is fully closed, SMS rides a Twilio-compatible adapter, email rides SMTP, and absent credentials development transports log every message so the flow stays testable. The ladder follows urgency—critical requests fan out over push, SMS, and email; high-urgency events add SMS; routine events remain on push and email—while guardrails keep it polite and safe to retry: a uniqueness journal keyed by recipient, channel, and event makes scheduler re-runs idempotent, non-critical SMS is deferred during night quiet hours, and request fan-outs are capped to the nearest recipients. A daily scheduler adds the pull side: re-engagement for inactive donors, 90-day eligibility reminders, camp reminders twenty-four hours before start, and inventory-expiry alerts to blood-bank staff. The platform ships as an installable Progressive Web App: a service worker caches the application shell for offline access, never caches live API traffic, and turns every push notification into a deep link that opens directly on the relevant screen.

### F. Blood Bank Inventory Subsystem

Inventory is held per blood group and, separately, per component. Add, update, and clear operations append movement records—collected, issued, or expired—so stock reflects an auditable history rather than an opaque counter. Two thresholds classify groups: at or below the critical threshold triggers immediate-action alerts, at or below the low threshold prompts scheduled collection. An expiry view lists units with time remaining and supports one-tap issue-first or discard with confirmation. Reservations hold units for specific hospitals pending confirmation and release them back to general stock when a request lapses.

### G. Camp Management Subsystem

Organizers create camps specifying title, organizer, city, venue, date, time window, and capacity. Donors browse upcoming camps, register while seats remain, and manage their registrations. On camp day, attendance is marked per registered donor, and completed donations are recorded, feeding both camp analytics and the platform-wide donation monitor.

### H. Governance and Analytics Subsystem

Facilities are verified before they operate: registration captures the ABDM Health Facility Registry identifier for hospitals or the Drugs-and-Cosmetics license number for blood banks; admin approval records the verification source—ABDM registry match, eRaktKosh license check, or manual document review—in an audit trail; and unverified facilities are hard-blocked from creating requests. Administrators also monitor every request and donation, review reports of suspect requests and suspect accounts, and act on audit logs that record actor, action, target, time, and source address. Analytics dashboards present request volumes, outcomes, group distributions, and donation trends; every tabular report can be exported as CSV, as an Excel-compatible workbook, or printed as a formatted PDF document.

## V. METHODOLOGY

### A. Request Creation

A hospital request carries the blood group, units, patient particulars, urgency (low to critical), a required-before timestamp, and the facility's location as city plus stored latitude and longitude. Emergency mode presets urgency to critical so matching and notification treat the case at top priority; new requests begin open.

### B. Candidate Filtering

Candidate donors are first narrowed by blood group and profile state—availability and eligibility—before any geometric work. Reducing the set algebraically prior to distance computation avoids evaluating donors who could never be contacted.

### C. Geographical Distance

Distance between the requesting hospital and a donor is computed with the Haversine formula over stored coordinates:

d = 2R · arcsin( √( sin²(Δφ/2) + cos φ₁ · cos φ₂ · sin²(Δλ/2) ) )  (1)

where R is the Earth's radius, φ denotes latitude, λ denotes longitude, and Δφ and Δλ are their differences. The result approximates the great-circle separation in kilometers. The platform stores coordinates once, at profile creation or explicit update, and does not track donors continuously; location sharing occurs only within a selected donation journey, as described in Section IV-D.

### D. Progressive Search Radius

Rather than querying a wide area immediately, discovery proceeds through staged radii—for instance 2 km, then 5, 10, 15, and 20 km—terminating as soon as enough candidates are found. Nearby donors are thereby favoured while sufficient coverage remains achievable for rare groups. A donor-facing map of open requests and a hospital-facing donor map both expose manual radius expansion as well.

### E. Donor Prioritization

Candidates are ordered by a weighted score of the form:

PriorityScore = w₁·S_distance + w₂·S_availability + w₃·S_recency + w₄·S_eligibility − w₅·P_recentAlcohol  (2)

Greater distance lowers the score; confirmed availability and eligibility raise it; a recent prior donation lowers it because the inter-donation interval must elapse; and recent alcohol consumption carries a strong penalty. The score ranks candidates for human decision-making and never substitutes for clinical screening by qualified staff. In the donor-comparison interface, the same factors are presented side by side, with the leading candidate labelled as the best match.

### F. Response and Selection

A donor's response to a request is stored with the donor and request identifiers and progresses through pending, selected, or declined states. The hospital reviews responses, optionally through the comparison view, and selects one donor; the selection links the response to the subsequent tracking and completion stages.

### G. Live Tracking and Arrival Estimation

During the tracked phase, the remaining distance is recomputed as new positions arrive:

d_remaining(t) = haversine( donor(t), hospital )  (3)
ETA(t) = d_remaining(t) / v̄  (4)

where v̄ is an average urban travel speed. The client renders the position, remaining distance, and ETA, and expresses progress as the fraction of the initial distance already covered. Arrival is declared either when the remaining distance falls below a small threshold or when the donor confirms arrival explicitly; either event stops location sharing and notifies the counterparty.

### H. Inventory Expiry Classification

Each inventory unit carries a collection date and an expiry horizon by component. Units are classified by remaining time: at or below one day as discard-now, at or below three days as expiring-soon, at or below seven days as watch, and otherwise safe. The issue-first action surfaces the earliest-expiring compatible unit, and discarding removes the batch while appending an expiry movement record.

### I. Notification Dispatch

Lifecycle transitions emit typed notifications. The dispatch layer writes an in-app record for every recipient, mirrors the event to WebSocket rooms, and routes out-of-app representations through the urgency ladder described in Section IV-E: push to every registered device, SMS and email for urgent events, per-user preferences honored, quiet hours applied to non-critical SMS, and a uniqueness claim per recipient, channel, and event making redelivery idempotent. Unread counts drive the bell indicator, and read state transitions are idempotent.

## VI. IMPLEMENTATION

### A. Technology Stack

Table I lists the technologies used in the completed implementation.

**TABLE I — BloodLink Technology Stack**

| Layer | Technology |
|---|---|
| Frontend framework | React.js (single-page application) |
| Build tooling | Vite |
| Frontend routing | Hash-based client router with role-aware guards |
| HTTP client | Axios with JWT request interceptor |
| Iconography | Lucide icon set |
| Styling | Custom design system with Inter typeface |
| Backend runtime | Node.js |
| Web framework | Express.js |
| Realtime transport | WebSocket (ws) with REST polling fallback |
| Database | PostgreSQL (versioned SQL migrations) |
| Cache / scale layer | Redis via ioredis (optional; in-process fallback) |
| Out-of-app delivery | Web Push (VAPID), SMTP e-mail, Twilio-compatible SMS |
| Authentication | JSON Web Tokens (JWT) + dual-channel OTP verification |
| Password security | bcrypt hashing |
| API style | REST (93 endpoints, 12 modules) |
| Maps and tracking | Self-contained vector map, Haversine geolocation |
| Automated verification | 76-check end-to-end regression suite |
| Mobile experience | Installable PWA: service worker, offline shell, Web Push deep links |
| Load testing | Autocannon |
| Database analysis | PostgreSQL EXPLAIN (ANALYZE, BUFFERS) |

### B. Database Implementation

The relational schema is organized around a central users table with role-specific profile tables and transactional entities, versioned in twelve idempotent SQL migration files applied by a tracked migration runner that is safe on both fresh and existing databases, and accelerated by fifty indexes covering identity lookups, request listings, geospatial retrieval, inventory expiry, and audit ranges. Ephemeral OTP codes are deliberately excluded from the relational store: they live in Redis with a five-minute TTL and an atomic resend cooldown, and only the verification outcome persists. The principal entities are:

- "users" — identity, credentials, role, OTP verification state, and shared profile data
- "donors" and "hospitals" — role-specific attributes, coordinates for geo matching, and registry-backed verification columns (ABDM Facility ID, license number, recorded verification source)
- "blood_requests" — the request record and its status
- "responses" and "blood_request_matches" — donor replies and durable, scored candidate matches
- "donation_history" — completed donations linked to requests
- "notifications", "push_subscriptions", and "notification_deliveries" — in-app records, device push endpoints, and the outbound delivery journal
- "camps" and "camp_registrations" — camp records, capacity, and sign-ups
- inventory and reservation records — component stock, movements, and FIFO holds
- audit records — actor, action, target, timestamp, and source address

### C. Authentication, Authorization, and Session Handling

Registration hashes passwords with bcrypt before storage, requires OTP verification of both email and mobile before first login, and issues a signed JWT with a four-hour expiry. Every protected route validates the token and rechecks session validity: a Redis denylist revokes the tokens of suspended users or changed passwords instantly (a direct status recheck serves the same guarantee without Redis), and the user's role gates each operation, so actions reserved for one role are unreachable by another. The client attaches the token to each request through an interceptor, treats a 401 as session expiry, and protected client routes redirect users attempting another role's pages to their own portal.

### D. Frontend Architecture

The presentation layer follows a component architecture with a shared application shell: a fixed sidebar on desktop that collapses to icons, a drawer on tablets, and a compact header with a five-item bottom navigation bar on phones. Every portal page composes reusable primitives—stat cards, request and donor cards, status and blood-group badges, search inputs, filter dropdowns, confirmation dialogs, toasts, loading, empty, and error states, data tables, and chart cards. A master list of 178 functional items across twelve categories is implemented in full, and the interface was built against an eighteen-screen visual reference covering all five roles on desktop and mobile.

### E. REST API Surface

The backend exposes 93 REST endpoints across twelve modules: authentication with profile, password, preferences, and dual-channel OTP verification; blood requests, including creation with automatic donor fan-out, nearby-donor discovery with bounded payloads, progressive donor finding, responses, selection, completion, donation history, per-request tracking operations, and certificates with a public code-based verification endpoint; blood-bank inventory, alerts, expiry classification, reservations, inquiries, transfers, and identity lookup; hospital-to-hospital requests; camps with registration, attendance, and collection recording; administration over users, facility verification, moderation, and audit logs; and search, forecasting, reports, and notification operations including push subscription management. All business endpoints require authentication, role checks constrain each group, rate limiting protects authentication and global traffic, and a health endpoint reports database latency.

### F. Scalability and Deployment Posture

Every stateful concern sits behind a Redis-optional interface: rate limiting uses cluster-wide sorted-set windows, hot read paths (nearby-donor searches, the open-request browse view, global search, camp lists, dashboards, and reports) flow through a two-tier cache invalidated at every write point, and WebSocket room fan-out relays over Redis pub/sub when configured—each falling back to an in-process equivalent otherwise. A single instance needs no external services; a clustered deployment adds Redis alone, keeps all journey state in PostgreSQL, and needs no sticky sessions. Unreachable Redis degrades gracefully to local operation, and email and SMS adapters are selected purely by environment variables.

### G. Reporting and Export

Analytics tables are exportable entirely client-side: CSV generation serializes rows with escaping; the Excel path writes a styled workbook-compatible document; and the PDF path renders a print-formatted report for the browser's save-as-PDF dialogue. Donation certificates print through the same mechanism from a dedicated certificate view.

## VII. EXPERIMENTAL EVALUATION

Evaluation combined functional coverage testing, API load testing, and database query analysis.

### A. Functional Coverage

The completed platform was verified against the 178-item functional master list. Table II summarizes coverage by category; every item is implemented, with loading, empty, and error states present on portal pages and confirmation dialogs guarding sensitive actions. Beyond interface-level review, a 76-check automated end-to-end regression suite exercises the running system against a live PostgreSQL deployment—dual-OTP registration for all five roles, the unverified-facility gate, geospatial matching, response, selection, tracked journeys with computed arrival, completion, certificates, inventory, camps, moderation, audit trails, token revocation, and outreach journaling—so every subsystem regression is caught before release.

**TABLE II — Functional Coverage by Category**

| Category | Items |
|---|---|
| Authentication and account management | 12 |
| Donor module | 16 |
| Hospital module | 20 |
| Nearby donor discovery | 14 |
| Blood request and matching | 9 |
| Notification module | 10 |
| Blood bank module | 16 |
| Hospital-to-hospital interaction | 11 |
| Blood camp management | 17 |
| Administration | 19 |
| Search, reports, and analytics | 13 |
| Common UI components | 21 |
| **Total** | **178** |

Functional exercises covered registration and authentication for each role, standard and emergency request creation, nearby-donor discovery with radius expansion, response, comparison, and selection, live journey tracking with arrival confirmation, completion, donation history, certificate printing, inventory and reservation operations, camp recording, notification behaviour, moderation, dashboards, and export in all three formats.

### B. API Performance Testing

Backend behaviour under growing concurrency was observed with Autocannon against the containerized Linux test environment, which also hosted the PostgreSQL instance and the 20,038-donor seeded database. A baseline run against the plain root endpoint is summarized in Table III.

**TABLE III — Baseline API Load Test Results (sandbox test environment)**

| Connections | Requests/sec | Average latency | P99 latency |
|---|---|---|---|
| 1 | ~3,078 | ~0.04 ms | ~1 ms |
| 10 | ~4,368 | ~1.63 ms | ~8 ms |
| 25 | ~4,563 | ~4.89 ms | ~13 ms |

Throughput saturates near 4,500 requests per second with two-digit millisecond tail latency at twenty-five connections; on the authors' workstation the same endpoint was previously observed at approximately 11,600 requests per second at one connection, indicating the sandbox ceiling reflects the shared test environment rather than the architecture.

### C. Nearby-Donor API Evaluation

The nearby-donor endpoint performs database retrieval plus geometric scoring, ranking, and a bounded 100-row JSON payload, so it was measured at two donor-population scales. At 558 donors the full ranked payload sustained 231–321 requests per second (4–77 ms average latency). At 20,038 donors an early unbounded variant that serialized every candidate collapsed to approximately 9 requests per second—payload-bound rather than query-bound—motivating a LIMIT-bounded contract (100 donors by default, 500 maximum) that restored predictable latency, shown in Table IV.

**TABLE IV — Nearby-Donor API at 20,038 Donors (radius 20 km, bounded payload)**

| Connections | Requests/sec | Average latency | P99 latency |
|---|---|---|---|
| 1 | ~38 | ~25.6 ms | ~32 ms |
| 10 | ~70 | ~140.3 ms | ~229 ms |
| 25 | ~71 | ~337.7 ms | ~520 ms |

The measurements isolate the dominant scale cost as response serialization rather than distance computation, demonstrating that bounding payloads—not tuning trigonometry—is the decisive engineering lever as the donor population grows. A ten-second result cache for identical queries then multiplies throughput thirty-fold: the same endpoint measured approximately 1,152 requests per second at one connection (0.16 ms average latency) and 1,321 at twenty-five, because repeated searches from the same hospital resolve from cache instead of recomputing geo rankings.

### D. Database Evaluation

The donor-matching query was examined with PostgreSQL EXPLAIN (ANALYZE) at the 20,038-donor scale. The composite index on blood group, availability, eligibility, and coordinates engages as a Bitmap Heap Scan retrieving 573 candidate rows within the 20 km bounding box in **2.04 ms** of database execution, after which the Haversine refinement ranks the survivors. Two planner behaviours matter: on small datasets the planner correctly prefers a sequential scan, so the index pays off precisely as the population grows—the condition that matters at platform scale—and because the bounding-box predicate discards out-of-radius candidates before any trigonometry, query cost stays low even when the radius captures hundreds of donors. An earlier unindexed baseline of approximately 60 ms for the same query shape indicates the practical effect of the composite index and prefilter.

### E. Interface and Responsiveness Evaluation

The five portals were exercised at desktop, tablet, and mobile widths: the sidebar collapses to an icon rail on tablets, content reflows to single columns on phones without horizontal overflow, and a five-item bottom navigation presents each role's key sections. The eighteen reference screens were reviewed against the specification, and the live tracking, inventory, and analytics views were verified on all three widths.

## VIII. RESULTS AND DISCUSSION

The completed system demonstrates that emergency blood coordination can be carried end to end by one platform: from a hospital's structured request, through geographically and clinically aware donor discovery, responses, and reasoned selection, through the tracked physical journey of the chosen donor, to completion, durable history, and donor recognition. The role model proves practical: five portals operate over one codebase and one schema, with access control enforced at the API and reflected in navigation, giving hospitals a dependable picture of every request's stage and replacing the fragmented visibility of informal channels, while ABDM-backed verification keeps unvetted facilities from reaching donors at all.

Live tracking closes the gap between selection and completion: the hospital observes distance, arrival, and progress in real time over WebSocket, the donor receives guidance, and arrival confirmation ends sharing automatically. Location exposure stays minimal—coordinates are shared only for the selected journey and only with the counterparty facility.

The inventory and camp subsystems extend the platform beyond ad-hoc donor matching into routine blood operations: component-wise stock with expiry classification reflects the different lifetimes of platelets, plasma, and cells, reservations prevent double-commitment of scarce units, and camp management feeds the same history and analytics records as hospital donations.

Performance measurements show a backend that sustains the tested concurrency with sub-15-millisecond tail latency on plain endpoints and bounded, predictable latency on the matching endpoint, whose database execution measures 2.04 ms at 20,038 donors under a bitmap-index plan and whose ten-second result cache lifts repeated searches from 38 to 1,152 requests per second. The scale experiment separating payload bounding from query tuning carries a practical lesson for similarly structured systems: response shaping, not geometric computation, governs end-to-end latency as data grows. These figures derive from a shared containerized test environment and should not be read as production capacity.

Limitations remain as deployment concerns rather than design gaps: live SMS and email delivery await production gateway credentials and DLT-registered templates (development transports log every message meanwhile), demand forecasting is heuristic pending a trained model, the vector map is intentionally self-contained, WhatsApp was evaluated and deliberately excluded, and background location without an open application is impossible on the web platform by design—so matching relies on last-known coordinates and tracking on consent-based sharing during journeys.

## IX. CONCLUSION

This paper presented the completed BloodLink platform, a full-stack, role-based web system that coordinates emergency blood requests across donors, hospitals, blood banks, camp organizers, and administrators. The system unifies request management, Haversine-based geospatial matching with progressive radius search and weighted prioritization, donor responses and selection, live journey tracking with arrival estimation over WebSocket, blood bank inventory with component and expiry control, camp management with attendance and recorded collections, a multi-channel notification center with out-of-app escalation, donation certificates and statistics, platform governance with ABDM-backed facility verification, monitoring, moderation, and audit logs, and analytics with CSV, Excel, and PDF export. Security rests on JWT authentication, dual-channel OTP verification, bcrypt hashing, and role-based authorization enforced at every protected boundary.

Implementation with React.js, Node.js, Express.js, and PostgreSQL yields a practical architecture whose functional completeness was verified both against the 178-item master list and by a 76-check automated regression suite against a live PostgreSQL deployment, and whose performance was baselined under load—including a 2.04 ms indexed geospatial matching query over a 20,038-donor database.

Future work targets production gateway activation with DLT-registered SMS templates, PostGIS-backed spatial indexes beyond the composite-index range, queue-backed scheduling for clustered outreach, trained demand-forecasting models, full cartographic providers, and optional native packaging should background location ever become a requirement.

BloodLink thereby demonstrates a structured, secure, and measurable foundation for coordinating emergency blood donation at platform scale.

## ACKNOWLEDGMENT

The authors thank the Department of Computer Science and Engineering, CVR College of Engineering, for supporting this work.

## REFERENCES

[1] A. M. Mostafa, A. E. Youssef, and G. Alshorbagy, "A Framework for a Smart Social Blood Donation System Based on Mobile Cloud Computing," Health Informatics—An International Journal, 2014.

[2] K. Swetha and O. Bhavani, "ABlood: An Efficient Way to Search Blood Donors Using GPS," International Journal of Advanced Research in Computer and Communication Engineering, 2015.

[3] J. Li, W. Fu, and Y. Huang, "A Survey on Mobile Blood Donation Applications," in Proc. International Conference, 2019.

[4] S. K. Singh, "Blood Hub: Blood Delivery Management System," 2023.

[5] AI-Based Blood Donation Management System, in Proc. ICSSAS, 2023.

[6] Rakt Setu: A MERN-Based Blood Donation Platform, 2024.
