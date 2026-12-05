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

## Abstract—Emergency treatment often depends on how quickly compatible blood can be arranged, yet the search for a willing donor is still carried out through phone calls, chat groups, and manually maintained lists. These informal channels make it difficult to weigh blood group, distance, availability, and donation history together, and they leave hospitals without a dependable view of where a request stands. This paper presents the completed BloodLink platform, a full-stack web application that coordinates emergency blood requests across five distinct user roles: donor, hospital, blood bank, camp organizer, and administrator. Hospitals raise structured requests that specify blood group, units, patient details, urgency, deadline, and location. Candidate donors are filtered by compatibility and by geographic proximity computed with the Haversine formula, expanded through a progressive search radius, and ordered by a weighted priority score. After a hospital selects a donor, a live tracking subsystem shares the donor's position with the hospital, estimates the remaining distance and arrival time, and offers turn-by-turn guidance to the donor until arrival is confirmed. The platform further provides blood bank inventory control with component-wise stock, expiry classification, and reservations; donation camp management with registration and attendance; a notification center with in-app, email, and SMS preferences; printable donation certificates; and analytics with CSV, Excel, and PDF export. The system is implemented with React.js on the frontend, Node.js with Express.js on the backend, and PostgreSQL for storage, secured by JSON Web Token authentication, bcrypt password hashing, and role-based access control. A 178-item functional master list spanning twelve feature categories is fully implemented, and load tests of the REST API together with PostgreSQL query analysis establish a performance baseline for the completed system.

## Keywords—Blood Donation, Emergency Blood Request, Donor Matching, Geospatial Search, Haversine Distance, Live Location Tracking, Role-Based Access Control, Inventory Management, PostgreSQL, REST API

## I. INTRODUCTION

Blood supports an extensive range of clinical activity, from trauma resuscitation and surgical procedures to obstetric emergencies and the ongoing care of chronic conditions. When such needs arise unexpectedly, the speed with which a compatible and willing donor can be located becomes part of the quality of care itself. In routine practice, however, that search rarely runs through a coordinated system. Hospital staff telephone acquaintances, broadcast messages in messaging groups, and consult contact lists that volunteers maintain by hand. Each of these channels holds a fragment of the necessary information, so no single view exists of who is available, how near they are, whether they are eligible, or how a given request is progressing.

Prior work has demonstrated that digital platforms can improve donor registration, communication, and search. What remains scarce is a single system that carries an emergency request through its entire life—creation, donor discovery, responses, selection, physical travel of the donor to the facility, completion, and durable record keeping—while also serving the other parties that participate in blood availability: blood banks that hold stock, organizers who run donation camps, and administrators who govern the platform.

This paper describes the completed BloodLink system, which addresses that need. BloodLink assigns every authenticated user exactly one of five roles—donor, hospital, blood bank, camp organizer, or administrator—and presents each role with its own navigation, dashboard, and permitted actions. The principal contributions of this work are:

1. A unified, role-based web platform that serves five distinct stakeholder types from one codebase and one database.
2. An end-to-end emergency request lifecycle covering creation, geospatial donor discovery, donor responses, hospital selection, live travel tracking, completion, and history.
3. Location-aware donor matching based on stored coordinates, the Haversine distance, a progressively widening search radius, and a weighted priority score.
4. A live tracking subsystem that, once a donor is selected and consents, conveys the donor's position to the hospital together with remaining distance and estimated arrival time, and provides turn-by-turn directions to the donor.
5. Blood bank inventory management with blood-group and component views, expiry classification, low-stock alerts, reservations, and a full movement history.
6. Donation camp management spanning camp creation, donor registration, attendance, and recorded collections.
7. A notification center with unread counts, per-category preferences, and in-app, email, and SMS channel selection.
8. Donor-facing record features, including donation statistics and a printable certificate of donation.
9. Administrative governance with facility verification, request and donation monitoring, reported-content moderation, and audit logs.
10. Reporting utilities that export analytics as CSV, Excel-compatible files, and print-ready PDF documents.
11. A security model built on JSON Web Tokens, bcrypt password hashing, and route-level role authorization.
12. An evaluation comprising functional coverage of a 178-item master list, REST API load tests, and PostgreSQL query analysis.

The remainder of the paper is organized as follows. Section II reviews related work. Section III identifies the research gaps. Section IV presents the proposed system architecture and its subsystems. Section V details the methodology, including the matching, prioritization, and tracking computations. Section VI describes the implementation. Section VII reports the experimental evaluation, Section VIII discusses the results, and Section IX concludes.

## II. LITERATURE REVIEW AND RELATED WORK

A substantial body of research applies information technology to blood donation, addressing donor enrolment, communication, search, logistics, and forecasting. Six representative efforts are summarized below and contrasted with the present work.

**A. Mobile Cloud-Based Donation Frameworks.** Mostafa et al. [1] proposed a framework built on mobile cloud computing in which donor records and the communication between participants are maintained centrally. Their results show that a cloud-backed store keeps donation data accessible and orderly. A central registry alone, however, does not resolve the urgent case, which additionally requires selecting donors for one specific request by compatibility, distance, and willingness at that moment.

**B. GPS-Based Donor Search.** Swetha and Bhavani [2] implemented a search tool driven by GPS coordinates that locates compatible donors near a patient. The work demonstrates the value of positional data for shrinking the search space when time is short. BloodLink retains the location principle but embeds it inside a complete request lifecycle and augments raw distance with eligibility, availability, and donation-recency factors.

**C. Mobile Donation Applications.** Li et al. [3] surveyed mobile blood donation applications and observed that mobile technology, location services, and notifications can raise participation and improve communication. Such applications confirm that digital channels reach donors effectively; emergency coordination, though, further demands persistent server-side storage, authentication, authorization, request-state tracking, and historical records, all of which the present platform supplies.

**D. Location-Aware Blood Logistics.** The Blood Hub system [4] studied location-aware delivery of blood between blood banks and hospitals, applying mapping technology to supply movement. BloodLink addresses the complementary problem of matching individual donors to requesting facilities and, in its completed form, adds the physical coordination of the chosen donor's journey to the facility through live tracking.

**E. AI-Based Management and Forecasting.** An AI-based donation management system presented at ICSSAS [5] applied deep neural networks on the MERN stack to forecast blood demand. Forecasting supports planning, whereas the present platform concentrates on operational coordination; demand prediction remains available to BloodLink as a future extension, and an insights view has been reserved in the interface for that purpose.

**F. MERN-Based Donation Platforms.** Rakt Setu [6] is a MERN-stack platform with geospatial features for donor registration and emergency requests, showing that contemporary web technology suits donation coordination. BloodLink pursues a comparable goal with a PostgreSQL relational core, a stricter five-role access model, and a broader functional scope that includes inventory, camps, certificates, and reporting.

**G. Summary.** Collectively, the reviewed systems establish that centralized donor data, location-based search, mobile and web delivery, and intelligent analysis each contribute to better coordination. What the literature largely treats separately—the request lifecycle, the participation of blood banks and camps, the physical journey of the selected donor, and platform governance—is combined in the single system described here.

## III. RESEARCH GAP

The reviewed work reveals several gaps that the completed BloodLink platform is designed to close.

First, donor registration and donor search are frequently isolated features rather than stages of one managed emergency lifecycle that ends in a stored donation record.

Second, distance narrows a candidate set but does not by itself order it; availability, time elapsed since the last donation, and other profile attributes materially change who should be contacted first.

Third, discovering a donor is only the middle of the coordination problem. Hospitals must receive responses, compare candidates, select one, and then wait for that person to physically arrive—a phase that earlier systems leave unmanaged and unobserved.

Fourth, blood availability is not held by hospitals alone. Blood banks maintain component-wise stock with strict expiry behaviour, and hospitals exchange blood among themselves; neither inventory control nor inter-facility transfer appears in most donor-search systems.

Fifth, donation camps recruit donors at scale, yet camp organization—creation, registration, attendance, and recorded collections—is seldom integrated with the platform that handles requests.

Sixth, participants have genuinely different responsibilities. Donors, hospitals, blood banks, camp organizers, and administrators require distinct interfaces and distinct permissions, which demands role-based access control rather than a shared screen set.

Seventh, finished donations should remain on record both for the donor, as recognition such as certificates and personal statistics, and for the platform, as monitored activity and audit trails.

Finally, an emergency application must be evaluated beyond functional correctness: backend response time, behaviour under concurrent load, and database query behaviour all require measurement.

## IV. PROPOSED SYSTEM

BloodLink is a central, web-based platform in which every participant interacts through a role-specific portal backed by shared services for requests, matching, tracking, inventory, camps, notifications, and governance.

### A. System Architecture

The architecture retains a conventional three-layer separation:

Presentation Layer → Application Layer → Data Layer

The presentation layer is a React.js single-page application. It renders a public website for prospective donors and partners, authentication pages, and five role portals. Navigation is role-aware: the sidebar, mobile bottom bar, and available pages are generated from the authenticated role, and protected routes redirect a user who attempts to reach another role's pages.

The application layer is a Node.js and Express.js service exposing a REST API. It enforces authentication and role authorization, manages blood requests and their lifecycle, performs donor matching, records donations, serves dashboards, and dispatches notifications.

The data layer is PostgreSQL. It holds users and role profiles, blood requests, donor responses, matching records, donation history, notifications, camp and registration records, inventory and reservation data, and audit logs.

### B. Role Model and Portals

Five roles are supported, each with a dedicated dashboard and navigation set.

**Donor.** Maintains a profile with blood group and location, controls an availability toggle, receives emergency requests nearby, responds to suitable requests, follows a live route to the hospital after selection, views personal statistics, prints donation certificates, registers for camps, and configures medical information, reminders, and privacy settings.

**Hospital.** Creates emergency blood requests individually or in emergency mode with urgency preset to critical; tracks each request through a four-stage lifecycle view; compares responding donors side by side; watches the selected donor's live journey on a map with distance, ETA, and progress; manages transfers and peer-to-peer hospital requests; consults analytics; and exports reports.

**Blood Bank.** Manages blood-group inventory with add, update, and clear operations; receives low-stock alerts classified as critical or low; classifies units by expiry horizon and issues the earliest-expiring stock first; manages components—whole blood, packed cells, platelets, and plasma—each with its own shelf life and storage temperature; holds reservations for pending hospital requests; answers hospital inquiries; records every stock movement in an auditable history; and reviews operational reports.

**Camp Organizer.** Creates camps with capacity and schedule, tracks registrations and available seats, marks attendance, records completed donations, and reviews camp reports.

**Administrator.** Oversees users, donors, hospitals, and blood banks; verifies facilities; monitors blood requests and donations platform-wide; moderates reported requests and reported users; inspects audit logs; and manages platform settings.

### C. Extended Request Lifecycle

The lifecycle that earlier versions of the system implemented—create, discover, respond, select, complete, record—is extended with a tracked physical phase:

Create Request → Find Potential Donors → Donor Response → Hospital Selection → Live Journey Tracking → Arrival Confirmation → Complete Request → Record Donation History → Certificate Availability

The tracked phase is the substantive addition: between selection and completion, the platform no longer waits silently but represents the donor's approach to the hospital.

### D. Live Donation Tracking Subsystem

When a hospital selects a donor, a tracking view becomes available to both parties. The donor's client obtains positional fixes—continuously from the browser geolocation interface where permitted, or from the donor's saved coordinates otherwise—and forwards progress to the application layer. The hospital's client polls the tracking resource and renders the donor's position on a self-contained vector street map, together with the remaining distance, an estimated arrival time, a journey progress percentage, and the timestamp of the last update. A journey timeline marks acceptance, departure, the halfway point, and arrival. The donor, in parallel, sees the destination hospital, the planned route, and turn-by-turn guidance, and may confirm arrival explicitly, which stops position sharing and notifies the hospital. Sharing is scoped to the single donation journey and ends automatically at arrival, reflecting the platform's data-minimization posture.

### E. Notification Subsystem

A persistent notification center serves every role. Events such as new matching requests, donor responses, selections, completions, and camp reminders generate notification records with type, message, read state, and timestamp. A bell control in the top navigation exposes the unread count and a dropdown of recent items; the full center lists history with mark-as-read and mark-all-as-read actions. Preferences distinguish categories—new requests, donor responses, camp reminders, transfers, coordination, and system updates—and delivery channels, with independent switches for in-app, email, and SMS delivery.

### F. Blood Bank Inventory Subsystem

Inventory is held per blood group and, separately, per component. Add, update, and clear operations append movement records—collected, issued, or expired—so that the stock reflects an auditable history rather than an opaque counter. Two thresholds classify groups: quantities at or below the critical threshold trigger immediate-action alerts, and quantities at or below the low threshold prompt scheduled collection. An expiry view lists units with the time remaining, flags batches that should be discarded or issued first, and supports one-tap issue or discard with confirmation. Reservations hold units for specific hospitals pending confirmation, validating requested quantities against available stock, and release held units back to general stock when a request lapses.

### G. Camp Management Subsystem

Organizers create camps specifying title, organizer, city, venue, date, time window, and capacity. Donors browse upcoming camps, register while seats remain, and manage their registrations. On camp day, attendance is marked per registered donor, and completed donations are recorded, feeding both camp analytics and the platform-wide donation monitor.

### H. Governance and Analytics Subsystem

Administrators verify facilities before they operate, monitor every request and donation, review reports of suspect requests and suspect accounts, and act on audit logs that record actor, action, target, time, and source address. Analytics dashboards present request volumes, outcomes, group distributions, and donation trends; every tabular report can be exported as CSV, as an Excel-compatible workbook, or printed as a formatted PDF document.

## V. METHODOLOGY

### A. Request Creation

A hospital request carries the required blood group, the number of units, patient particulars, an urgency level from low to critical, a required-before timestamp, and the facility's location as city text plus stored latitude and longitude. Emergency mode presets urgency to critical so that matching and notification treat the case at top priority. New requests begin in the open state.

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

Lifecycle transitions emit typed notifications. The dispatch layer writes an in-app record for every recipient and, per the recipient's channel preferences, forwards email and SMS representations through the configured gateways. Unread counts drive the bell indicator, and read state transitions are idempotent.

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
| Database | PostgreSQL |
| Authentication | JSON Web Tokens (JWT) |
| Password security | bcrypt hashing |
| API style | REST |
| Maps and tracking | Self-contained vector map, Haversine geolocation |
| API testing | Postman |
| Load testing | Autocannon |
| Database analysis | PostgreSQL EXPLAIN (ANALYZE, BUFFERS) |

### B. Database Implementation

The relational schema is organized around a central users table with role-specific profile tables and transactional entities. The principal entities are:

- "users" — identity, credentials, role, and shared profile data
- "donors" and "hospitals" — role-specific attributes, including coordinates
- "blood_requests" — the request record and its status
- "responses" — donor replies to requests and their states
- "blood_request_matches" — durable candidate matches with radius and status
- "donation_history" — completed donations linked to requests
- "notifications" — typed notification records with read state
- "camps" and "camp_registrations" — camp records, capacity, and sign-ups
- inventory and reservation records — component stock, movements, and holds
- audit records — actor, action, target, timestamp, and source

### C. Authentication, Authorization, and Session Handling

Registration hashes passwords with bcrypt before storage, and login issues a signed JWT with a four-hour expiry. Every protected route validates the token and loads the encoded identity; the user's role then gates each operation, so actions reserved for one role are unreachable by another. The client stores the token, attaches it to each request through an interceptor, and treats a 401 response as session expiry: the session is cleared, the user is informed, and the flow returns to sign-in. Protected client routes likewise redirect by role, and users attempting another role's pages are redirected to their own portal.

### D. Frontend Architecture

The presentation layer follows a component architecture with a shared application shell: a fixed sidebar on desktop that collapses to icons, a drawer on tablets, and a compact header with a five-item bottom navigation bar on phones. Every portal page composes reusable primitives—stat cards, request and donor cards, status and blood-group badges, search inputs, filter dropdowns, form fields, confirmation dialogs, toast notifications, loading, empty, and error states, data tables, and chart cards. A master list of 178 functional items across twelve categories—authentication and account management; the donor module; the hospital module; nearby donor discovery; blood request and matching; notifications; the blood bank module; hospital-to-hospital interaction; camp management; administration; search, reports, and analytics; and common interface components—is implemented in full, and the interface was built against an eighteen-screen visual reference covering the donor, hospital, blood bank, administrator, and organizer experiences on desktop and mobile.

### E. REST API Surface

The backend exposes endpoint groups for authentication and profile management; blood requests, including creation, listing, open-request retrieval, nearby-donor discovery, progressive donor finding, responses, response selection, completion, cancellation, and donation history for donors and hospitals; dashboards for donor, hospital, and administrator views; availability and location updates; and notifications with read and read-all operations. All business endpoints require authentication, and role checks constrain each group to its permitted callers.

### F. Reporting and Export

Analytics tables are exportable entirely client-side: CSV generation serializes rows with escaping; the Excel path writes a styled workbook-compatible document; and the PDF path renders a print-formatted report for the browser's save-as-PDF dialogue. Donation certificates print through the same mechanism from a dedicated certificate view.

## VII. EXPERIMENTAL EVALUATION

Evaluation combined functional coverage testing, API load testing, and database query analysis.

### A. Functional Coverage

The completed platform was verified against the 178-item functional master list. Table II summarizes coverage by category; every item is implemented, with loading, empty, and error states present on portal pages and confirmation dialogs guarding sensitive actions.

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

Functional exercises covered registration, authentication, profile management for each role, request creation in standard and emergency modes, retrieval of available and facility-owned requests, nearby-donor discovery with radius expansion, donor response, comparison and selection, live journey tracking with arrival confirmation, request completion, donation-history retrieval, certificate printing, inventory add, update, expiry, and reservation operations, camp creation, registration, attendance, and recording, notification delivery with read and read-all behaviour, moderation actions, dashboard retrieval, and report export in all three formats.

### B. API Performance Testing

Backend behaviour under growing concurrency was observed with Autocannon. A baseline run against the root API endpoint is summarized in Table III.

**TABLE III — Baseline API Load Test Results**

| Connections | Requests/sec | Average latency |
|---|---|---|
| 1 | ~11,612 | ~0.01 ms |
| 10 | ~8,120 | ~0.59 ms |
| 25 | ~5,372 | ~4.12 ms |
| 50 | — | ~12.62 ms |
| 100 | — | ~29.26 ms |

At fifty concurrent connections the 99th-percentile latency measured approximately 74 ms with a maximum near 170 ms; at one hundred connections the corresponding figures were approximately 159 ms and 344 ms. These values form the baseline for the plain endpoint as concurrent access rises.

### C. Nearby-Donor API Evaluation

The nearby-donor endpoint performs database retrieval plus geometric matching, so it was measured separately; results appear in Table IV.

**TABLE IV — Nearby-Donor API Load Test Results**

| Connections | Average latency | P99 latency | Maximum |
|---|---|---|---|
| 1 | ~3.31 ms | ~8 ms | ~171 ms |
| 25 | ~93.95 ms | ~159 ms | ~275 ms |
| 50 | ~124.48 ms | ~204 ms | ~211 ms |

The nearby-donor operation costs measurably more than the root endpoint, as expected for a query that filters candidates and computes distances.

### D. Database Evaluation

The donor-matching query was examined with PostgreSQL EXPLAIN (ANALYZE, BUFFERS). In the development test environment the query returned candidates filtered by blood group and location in approximately 60 ms, and the plan revealed scan and index behaviour that guides later optimization.

### E. Interface and Responsiveness Evaluation

The five portals were exercised at desktop, tablet, and mobile widths. The sidebar collapses to an icon rail on tablets, content reflows to single columns on phones without horizontal overflow, and a five-item bottom navigation presents each role's most important sections on small screens. The eighteen reference screens were reviewed against the visual specification, and the live tracking, inventory, and analytics views were verified functionally on all three widths.

## VIII. RESULTS AND DISCUSSION

The completed system demonstrates that emergency blood coordination can be carried end to end by one platform: from a hospital's structured request, through geographically and clinically aware donor discovery, through responses and a reasoned selection, through the tracked physical journey of the chosen donor, to completion, durable history, and donor recognition.

The role model proves practical. Five portals operate over one codebase and one schema, with access control enforced at the API and reflected in navigation, so each participant sees only the pages and actions that belong to its responsibilities. The lifecycle view gives hospitals a dependable picture of every request's stage, replacing the fragmented visibility of informal channels.

Live tracking closes the gap that earlier donor-search systems leave open between selection and completion. The hospital observes remaining distance, estimated arrival, and journey progress; the donor receives destination guidance; and arrival confirmation ends sharing automatically. The design keeps location exposure minimal—coordinates are shared only for a selected journey and only with the counterparty facility.

The inventory and camp subsystems extend the platform beyond ad-hoc donor matching into routine blood operations. Component-wise stock with expiry classification addresses the fact that platelets, plasma, and cells have different lifetimes and storage conditions, while reservations prevent double-commitment of scarce units. Camp management connects large-scale donor recruitment to the same history and analytics records that hospital donations use.

Performance measurements show a backend that sustains the tested concurrency with modest latency on simple endpoints and correspondingly higher, but bounded, latency on the geometric matching endpoint. The approximately 60 ms matching-query baseline indicates headroom for optimization through spatial indexing, candidate pre-filtering, and connection-pool tuning. These figures derive from a development and test environment and should not be read as production capacity; establishing production performance requires larger donor datasets, higher concurrency, and production-like traffic.

Limitations remain. The tracking subsystem simulates or polls position updates through REST; a WebSocket channel would reduce latency and overhead. Email and SMS delivery depends on gateway configuration and was evaluated at the preference and record level. Demand forecasting, indicated by a reserved insights view, awaits a trained model and sufficient historical data. The vector map is intentionally self-contained, avoiding external tile services and API keys; integration with full cartographic providers is a straightforward future step where budgets permit.

## IX. CONCLUSION

This paper presented the completed BloodLink platform, a full-stack, role-based web system that coordinates emergency blood requests across donors, hospitals, blood banks, camp organizers, and administrators. The system unifies request management, Haversine-based geospatial matching with progressive radius search and weighted prioritization, donor responses and selection, live journey tracking with arrival estimation, blood bank inventory with component and expiry control, camp management with attendance and recorded collections, a multi-channel notification center, donation certificates and statistics, platform governance with verification, monitoring, moderation, and audit logs, and analytics with CSV, Excel, and PDF export. Security rests on JWT authentication, bcrypt hashing, and role-based authorization enforced at every protected boundary.

Implementation with React.js, Node.js, Express.js, and PostgreSQL yields a practical architecture whose functional completeness was verified against a 178-item master list, and whose API and database performance were baselined under load.

Future work will add WebSocket-based position streaming for lower-latency tracking, integration with full cartographic map providers, live SMS and email gateway deployment, trained demand-forecasting models to activate the reserved insights view, intelligent escalation of unfulfilled critical requests, and distributed deployment with production-scale load evaluation.

BloodLink thereby demonstrates a structured, secure, and measurable foundation for coordinating emergency blood donation at platform scale.

## ACKNOWLEDGMENT

The authors thank the Department of Computer Science and Engineering, CVR College of Engineering, for supporting this work.

## REFERENCES

[1] A. M. Mostafa, A. E. Youssef, and G. Alshorbagy, "A Framework for a Smart Social Blood Donation System Based on Mobile Cloud Computing," Health Informatics—An International Journal, vol. 3, no. 4, Nov. 2014.

[2] K. Swetha and O. Bhavani, "ABlood: An Efficient Way to Search Blood Donors Using GPS," International Journal of Advanced Research in Computer and Communication Engineering, 2015.

[3] J. Li, W. Fu, and Y. Huang, "A Survey on Mobile Blood Donation Applications," in Proc. International Conference, 2019.

[4] S. K. Singh, "Blood Hub: Blood Delivery Management System," 2023.

[5] AI-Based Blood Donation Management System, in Proc. ICSSAS, 2023.

[6] Rakt Setu: A MERN-Based Blood Donation Platform with Geospatial Features, 2024.
