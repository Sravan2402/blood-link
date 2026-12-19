# BloodLink: Role-Based Emergency Blood Donor Coordination Platform with Geospatial Matching

@author 1st|Venkata Nagaraju Thatha|Associate Professor, Department of CSE|CVR College of Engineering|Hyderabad, India|nagarajuthatha@gmail.com|0000-0003-0369-1639
@author 2nd|Sirasuvada Sravan Kumar|Department of Computer Science and Engineering|CVR College of Engineering|Hyderabad, India|sirasuvadasravankumar@gmail.com|0009-0009-7424-4896
@author 3rd|Gajula Siri Chandana|Department of Computer Science and Engineering|CVR College of Engineering|Hyderabad, India|sirichandanagajula@gmail.com|0009-0005-0490-5549

## ABSTRACT

Emergency treatment often depends on how quickly compatible blood can be arranged, yet the search for a willing donor still runs through phone calls, chat groups, and manually maintained lists that cannot weigh blood group, distance, and availability together. This paper presents BloodLink, a role-based web platform that carries an emergency blood request through its complete lifecycle—creation, donor discovery, donor responses, hospital selection, completion, and durable history—for five stakeholder roles: donor, hospital, blood bank, camp organizer, and administrator. Candidates are filtered by blood group, availability, and eligibility, measured by great-circle distance from stored profile coordinates, searched through progressively widening radii (2–20 km), and ordered by a transparent priority score; a composite donor-search index and a bounding-box pre-filter support the hot search path. Ephemeral state—short-TTL query caches, one-time passwords, session denylists, rate-limit windows, and notification fan-out—resides in an optional Redis layer, while PostgreSQL remains the sole durable store. On a 20,126-donor dataset, Autocannon tests at 1, 10, and 25 connections show the nearby-donor endpoint using process-local LRU caching, with Redis disabled during the reported benchmark experiments, sustaining 990–1,664 requests per second with worst-trial P99 latency of 2–30 ms, versus 36.6–68.6 requests per second with the cache bypassed, and EXPLAIN ANALYZE places the indexed 2 km search at 6.9 ms median. The React client ships as a standalone demonstration artifact; no production deployment or trained predictive model is claimed.

## KEYWORDS

Blood Donation, Emergency Blood Request, Donor Matching, Geospatial Search, Great-Circle Distance, Role-Based Access Control, Redis, PostgreSQL, REST API, Autocannon

## 1) Introduction

Blood transfusion is an essential component of modern healthcare, supporting a wide range of clinical activities, including trauma resuscitation, emergency surgeries, cancer treatment, childbirth-related complications, and the management of severe medical conditions. The timely availability of compatible blood plays a critical role in patient care, particularly during emergencies where delays in identifying suitable donors can create significant challenges for healthcare providers. Hospitals and blood banks must therefore maintain effective mechanisms to identify potential donors, verify their availability, and coordinate blood requirements. However, despite the importance of these activities, donor identification and coordination are still frequently dependent on informal communication channels, including telephone calls, messaging applications, social media groups, and manually maintained contact lists. These approaches often lack centralized information management, making it difficult to obtain a unified view of donor availability, blood groups, geographical proximity, and eligibility information.

One of the major challenges in the existing blood donation process is identifying suitable donors efficiently while considering multiple factors beyond blood-group compatibility. A potential donor must also be geographically accessible, available for donation, and satisfy relevant eligibility requirements. When donor information is scattered across different communication platforms, locating appropriate individuals can become time-consuming and may involve repeated communication and manual verification. Furthermore, the involvement of multiple stakeholders, such as individual donors, hospitals, blood banks, and blood donation camp organizers, introduces additional coordination challenges. The absence of a centralized platform connecting these participants can result in fragmented workflows and difficulties in managing donor information and blood-related requests. These challenges highlight the need for an integrated system that simplifies donor identification and supports structured coordination among different stakeholders.

To address these challenges, this paper presents BloodLink, a web-based blood donation management and donor coordination platform that provides a centralized environment for managing donor information and facilitating blood-related activities. The system supports five distinct user roles: donor, hospital, blood bank, camp organizer, and administrator. Every authenticated user is assigned exactly one of these roles, with dedicated navigation, dashboards, and permitted operations based on their responsibilities. This role-based architecture enables different stakeholders to interact with the platform through appropriate interfaces while maintaining controlled access to system functionalities. BloodLink also incorporates geographical donor matching using coordinates stored in donor and facility profiles, helping identify potential donors based on their proximity to a requesting location. The system uses registered profile coordinates rather than continuous background location tracking, and its deployed matching functionality does not depend on a trained machine-learning model.

In addition to donor identification, BloodLink integrates functionalities for managing donor profiles, coordinating blood requirements, supporting blood bank activities, and organizing blood donation camps. Authentication and role-based access control provide a structured mechanism for managing user access and separating stakeholder-specific operations. By bringing these activities together within a common application, the platform aims to reduce dependence on fragmented communication channels and improve the organization of blood donation-related workflows. The implementation is evaluated using a reproducible benchmarking approach, supported by a benchmark harness, raw latency records, and database query plans retained alongside the project code. These evaluation artifacts provide a basis for examining system performance and database execution characteristics while ensuring that the reported results correspond to the implemented application.

## 2) Literature Survey

Mostafa et al. [1] proposed a mobile-cloud framework with central donor records; a central registry alone, however, does not select donors for one urgent request by compatibility, distance, and willingness at that moment.

Swetha and Bhavani [2] used GPS-driven nearest-neighbour selection to locate compatible donors near a patient. BloodLink keeps the location principle but embeds it in a complete request lifecycle with explicit availability and eligibility gates and an exposed ranking formula rather than a black box.

Li et al. [3] reviewed 37 mobile blood-donation app studies—44.1% focus on finding donors—and reported donor-finding latencies of roughly 145–500 ms for GPS-based prototypes; those conditions differ from ours and are not directly comparable. Emergency coordination further demands persistent storage, authentication, request-state tracking, and history, all of which the present platform supplies.

The Blood Hub system [4] is a real-time web platform that connects donors and receivers with location tracing. BloodLink addresses emergency coordination within one managed lifecycle that ends in a stored donation record, with explicit eligibility gates and audited matching rather than live tracing.

An AI-based system presented at ICSSAS [5] applied a DNN-autoencoder on the MERN stack to real-time blood donor prediction and campaign optimization. The present platform concentrates on operational coordination; its demand view is a transparent moving-average heuristic, and a trained model remains future work (Section 5).

Rakt Setu [6] is an integrated mobile platform for expediting blood donation and request management. BloodLink pursues a comparable goal with a PostgreSQL relational core, a stricter five-role access model, an explicit Redis-optional ephemeral layer, and a reproducible evaluation.

Four gaps are identified through the reviewed material for which BloodLink aims to provide a solution. The registration of donors and searching is often considered separately from other elements of a single emergency lifecycle process culminating in the creation of an entry into a stored donations database. Distance filters out candidates but does not in itself determine their ordering; a process for determining the rank of candidates is required so that the hospital can understand why one donor is suggested first over another. Most of the systems do not specify where and how transitory data such as caches, single-use codes, rate limit counters, revocation lists, etc., are stored, expire and reconcile back to the relational core. Roles of participants in an emergency process are distinct enough to require role-based access control instead of a common interface.

## 3) Proposed Methodology

BloodLink is a web-based platform in which users interact through role-specific portals supported by shared services for request management, donor matching, inventory, camps, notifications, and governance.

**Users and Lifecycle**

Five types of users are supported, where each user type has a specific dashboard and navigation set. Donors have a donor profile including blood group and stored geographical coordinates; a donor availability toggle; receive emergency requests; respond to the request; check donation history and certificates. Hospitals make emergency requests; track their life cycle; compare donors who respond to the request; and make note of completion of the process. Blood banks have component-wise inventory with expiration classification, reservations, and movement records. Camp organizers create camps; manage registrations and attendance; and make collection records.

**Sub-systems Supporting the Solution**

Notifications. Each change in the lifecycle of the system generates in-app notifications recorded in a database and mirrored to WebSocket rooms. The out-of-app escalation subsystem sends urgent events using Web Push, SMS and email over pluggable adapters (during development transports log the message without credentials), under urgency-based routing, night-time silent hours for non-urgent SMS and a deduplication journal that guarantees idempotence on rerun by the scheduler. The scheduler runs daily to send re-engagement, donor eligibility reminders for 90 days, camp reminders and inventory expiration notifications.

Inventory. Blood banks manage stocks in terms of blood group and component (whole blood, packed cells, platelets, plasma); additions, updates and deletions add entries to the movement database—collection, issuance or expiration—making the stock auditable. Thresholds identify groups as critical and low; an expiry view contains units ordered by expiry date (issue first, discard) and the reservations keep units allocated to hospitals until confirmed or expired.

Camps. Camps are made based on capacity and schedule; donors sign up during availability of slots; on camp day attendance is noted and payments are noted, contributing to camp analytics and the overall donation monitor.

Governance. Facilities register either an ABDM Health Facility Registry number (in case of hospitals) or Drugs-and-Cosmetics license number (in case of blood banks); administrators note verification sources, which include registry match, eRaktKosh validation, or manual validation through documents, with unverified facilities being hard-blocked from making request. Administrators moderate reported requests and user accounts and also audit entries that note actor, action, target, time, and source.

Certificates and reporting. Donated amounts may be verified using a publicly viewable certificate code that only resolves to name and blood type. The dashboards show requests, results, and donation trends, while all tabulated reports are exported to either CSV format, Excel-compatible spreadsheet format, or printed format.

**System Architecture**

The architecture retains a conventional three-tier separation, shown in Fig. 1.

![Fig. 1. BloodLink system architecture: the React presentation layer talks to the Node.js/Express application layer over authenticated JSON, which reads from PostgreSQL for durable state and Redis for TTL-bound ephemeral state.](figs/architecture.png)

Presentation layer. The client is a single-page React.js application that is bootstrapped using Vite, and renders a public application, login and registration pages, and five role-based portals with role guards and hash routing, adding JWT to the request header using an Axios interceptor. The application is shipped as an installable Progressive Web App whose service worker caches the application shell for offline use but doesn't cache live requests to the API. The client is shipped as a separate front-end artifact – sessions are kept in the local storage, while a demo mode makes the interface usable when there's no backend connection available. The experiments described in this paper work on the REST API level.

Application layer. A service built using Node.js and Express.js serves up the REST API along with a WebSocket endpoint that uses JWT authentication via OTP on two channels and role authorization, handling the request-to-blood workflow, running donor discovery workflows (see Section 3), recording donations, offering dashboards, sending notifications, and running periodic notification jobs. Rate limiting, hot reads, and room fan-outs are delegated to Redis in case they are enabled and in-process implementations in case they aren't. The WebSocket rooms use one pub/sub channel in Redis for clustering, making sticky sessions unnecessary.

Layer of data. All the persistent facts—users, roles, requests, replies, matches, donations, notifications, camps, inventory, and audits—are stored in PostgreSQL using versioned migrations. Only volatile, reconstructible facts that have an explicit TTL are stored in Redis (Section 3). There is no fact that has its only copy in Redis; the system works without Redis.

**Request Creation and the Two Discovery Approaches**

A request from the hospital contains the blood group type, number of units needed, patient information, urgency level (low to critical), deadline, and location of storage at the hospital (city along with latitude and longitude). Emergency requests set the urgency to critical automatically while creating the request, and new requests start as OPEN status.

The creation process initiates the first discovery approach through a bounded nearest neighbour search, which narrows down potential donor pool based on their blood group, city, availability, and eligibility criteria through a latitude/longitude bounding box around the hospital, followed by exact great-circle distance calculation and sorting in ascending order, and returning the top 100 donors.

**Algorithm for Step-wise Matching Process**

1. A hospital raises an emergency request specifying blood group, units required, urgency, deadline, and location of facility.

2. Same-Blood-Group Filtering: the system filters out donors who have matching blood group with the one that has been specified in the request.

3. Availability and Eligibility Filtering: potential donors should have availability and eligibility status as true and stored latitude and longitude coordinates should be non-null. Recency of donation is used to assess suitability by the hospital but does not form part of the automated score.

4. Great-circle Distance Calculation: for each surviving donor, the geographical distance from the hospital to the donor is computed using spherical law-of-cosines formula from their stored latitude and longitude coordinates. Mean radius of the Earth is taken as 6,371 kilometres (km). The calculated distance is used to select donors within the specified search radius:

[EQ1] d = 6371 · cos⁻¹( sin(ϕ₁)sin(ϕ₂) + cos(ϕ₁)cos(ϕ₂)cos(λ₂−λ₁) )

where "d" is the great-circle distance between the hospital and donor in kilometers; "6371 km" is the radius of the Earth; φ₁ and φ₂ are the latitudes of the hospital and donor, respectively; and λ₁ and λ₂ are their longitudes. All angle measurements are first converted into radians prior to calculating the great-circle distance. In order to avoid floating point arithmetic error, the argument for the arc cosine function is clamped to the range [-1, 1]. This equation computes the great-circle distance between two geographic coordinates on a spherical Earth. These coordinates are saved in each respective profile and can be manually updated by the donor optionally using the geolocation capability of the browser. The system does not have the feature of background location tracking.

5. Progressive radii: The search algorithm ascends the radius ladder [2, 5, 10, 15, 20] km and terminates at the point where the first radius provides a match, hence favoring closer candidates while still being able to cover distant ones.

6. Each candidate receives an openly published deterministic PriorityScore, calculated identically by SQL ordering and the application code (see equation 2 below). This score includes both the location proximity element as well as any other elements specified at this time such as the presence of recent alcohol consumption.

[EQ2] PriorityScore(d) = 100 − 5 × distance_km(d) + δ(d)

[EQ2B] δ(d) = +20 if no recent alcohol consumption, otherwise −20

where d – any candidate donor who successfully completed steps 2-5. distance_km(d) - Great-circle distance (in kilometres) between requesting facility's co-ordinates and those of the donor's profile (calculated via Equation 1). alcohol_consumed_recently(d) - Boolean flag (default=false), defined on the donor's profile to indicate whether he/she declared having consumed alcohol recently.

The weighting of these different items is fixed during the development phase. For example here, "base" score=100, weighting factor for the distance parameter is five points per kilometre, and the weighting factor for δ is ±20 points.

The candidates are ordered by decreasing value of their total score (with tie-breakers for progressively-sized radii based on lower distance). Note that none of these constants was derived based on learning from data; see section 5 which indicates this score has not been validated with actual donor response data as of now.

Rationale is provided for each weight; the weighting of distance is especially important.

**Response, Selection, and Completion**

Each donor response is recorded against the corresponding blood request and donor. States are used to maintain the process of responding and selecting, namely: ACCEPTED_BY_DONOR, SELECTED_BY_HOSPITAL, and REJECTED_BY_HOSPITAL. Donor responses are processed, and the hospital examines the responders that responded and optionally compares them one with another in order to select the proper donor. After the donor has been selected, the corresponding blood request goes into the MATCHED state. The completion of the donation process results in registration of the corresponding transaction in the donation_history table that contains donor, hospital, and the corresponding blood request as well. Request is set to the state of being COMPLETED, and the donor and the hospital are notified. Request cancellation is performed explicitly from the hospital. It is important to note that BloodLink is the tool for donor identification and communication and is not meant to be a tool for making clinical decisions. It is up to the healthcare specialist to decide on donor suitability and medical issues.

**Technology Stack**

Table I lists the technologies used in the implementation.

**TABLE I — BloodLink Technology Stack**

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite, hash router, Axios JWT client, PWA shell |
| Backend runtime | Node.js 22 + Express 5.2 |
| Database | PostgreSQL 19; 12 idempotent SQL migrations |
| Ephemeral store | Redis (optional) via ioredis; in-process LRU fallback |
| Realtime | WebSocket (ws) rooms for notification fan-out; REST fallback |
| Authentication | JWT (4 h) + bcrypt + dual-channel OTP (email/SMS adapters) |
| Authorization | Role-based middleware over five roles |
| API | REST, 93 business endpoints, JSON |
| Distance search | SQL spherical law of cosines on a 6371 km sphere |
| Load testing | Autocannon 9.0 |
| Query analysis | EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) |
| Regression | 76-check API suite against live PostgreSQL |

**Database Design**

The schema revolves around a central users table with one-to-one role profiles (donors, hospitals, blood_banks, camp_organizers) and transactional data; Fig. 2 illustrates the main entities and their relations. The requests from a hospital cascade with the hospital, responses and matches cascade with both request and donor, donation_history has nullable request relation to keep camp donations valid without request relation, while notifications refer to users directly and have a soft request relation; fifty-three indexes power the hot queries (55 indexes total over the twelve migrations, two deleted with the OTP table): the important indexes for the matching algorithm are idx_donor_geo (blood_group, available_for_requests, eligibility_status, latitude, longitude), which powers the initial bounding-box filtering before the trigonometry is done, and idx_donor_city, which provides for the same-city fan-out condition. The listing queries rely on idx_request_status_created (status, created_at DESC) and idx_request_hospital; response and match tables have foreign keys indexed; the notification feeds have idx_notification_user (user_id, is_read, created_at DESC); donation history has donor, hospital, and timestamp indexes.

![Fig. 2. Core database design: entity relationships among users, donors, hospitals, blood requests, responses, matches, donation history, and notifications, with the indexes that serve each hot access path.](figs/er.png)

**Redis: Ephemeral Commands with Explicit Time-to-Lives**

Redis is optional (REDIS_URL); without it, the caching and OTP commands described below will employ in-process alternatives (an in-process LRU and an in-process code map respectively), and session revocation will revert to checking the database status again. The supported commands are listed in Table II; only these operate on Redis.

**TABLE II — Implemented Redis Operations**

| Surface | Redis structure | TTL |
|---|---|---|
| Hot-read cache | JSON string (GET/SET/DEL) | 5–60 s by surface |
| OTP code | JSON {codeHash, attempts, target} | 300 s; deleted on success |
| OTP resend cooldown | SET NX flag | 60 s |
| Session denylist | string flag per user | 14,400 s (= JWT lifetime) |
| Rate-limit window | sorted set (ZREMRANGEBYSCORE/ZADD/ZCARD) | window; PEXPIRE |
| Room fan-out | pub/sub channel bl:rooms:all | none (ephemeral) |

Hot-read cache is twinned: an LRU cache local to the process sits in front of Redis, which in turn sits in front of the SQL loader; TTLs are 10 seconds for nearby/open requests and reports, 30 seconds for search and camps, 5 seconds for inventory, 15 seconds for insights, and 60 seconds for forecast. Writes invalidate based on a key prefix—locally and in Redis using SCAN + DEL—so outdated rankings won't be returned after state changes. OTP codes are JSON objects containing a hash of the code, its attempts count, and target channel; they have five-minute TTLs, decrement atomically, and are removed after successful validation—no codes ever get to the database (migration 012 removed that table; the only thing left is the email_verified/phone_verified flags). Session denylist allows a suspension or password reset to revoke a still valid four-hour JWT immediately. Rate limiting cuts, logs, counts, and removes a sorted set window per identity; pub-sub sends room envelopes for non-persistent cross-node broadcasting.

Redis and PostgreSQL complement each other; PostgreSQL contains all facts while Redis contains nothing but regenerable or counter-like state which can be discarded without a loss. Just one truth: both rate-limit and denylist tools work in failure-tolerant mode in case of Redis problems.

**Authentication and API Surface**

Passwords are hashed using bcrypt in registration, OTP verification of email and mobile numbers is done prior to first login, and signed JWT with expiry of four hours is provided by the system. All secured routes check the token and verify the session validity either using the denylist mentioned above or checking the status directly in the database if Redis server is down, after which the role of the caller is checked. The API is made up of 93 business endpoints (94 registered routes, out of which one is a test route), divided into nine route modules that cover authentication and profile; blood requests including creation, fan-out using nearby search, matching, responses, selecting, completing, and history; inventory and transfer; hospital-to-hospital requests; camps; administration and moderation; notifications; search, reports, and insights.

## 4) Experimental Validation and Results

**Experimental Setup**

Environment. Measurements ran on a host with 2 logical CPUs (Intel Xeon 2.60 GHz), 3.85 GiB RAM, and Linux 6.1.158 (x86-64), running Node.js v22.22.3, Express 5.2.1, PostgreSQL 19.0, and Autocannon 9.0.0, with application, database, and load generator colocated on that single host over loopback HTTP/1.1 without TLS. Redis was disabled (REDIS_URL=false), so the cache tier under test is the process-local LRU that fronts Redis in deployment; cluster-shared Redis caching was not measured. Global rate limiting and the daily scheduler were disabled to isolate application cost.

Dataset. The database held 20,126 synthetic donor profiles—single blood group (O+), single city, all eligible—joined to 20,217 user rows. This distribution is deliberately simple and is not representative of multi-group, multi-city production data; Section 5 returns to this constraint.

Procedure. For each endpoint and concurrency level (1, 10, 25 connections; pipelining 1), Autocannon ran three 5-second trials; tables report the mean of the three trials for throughput and average latency, the worst trial's P99, and the maximum latency observed. Every request carried a short-lived JWT signed for an existing verified hospital user; token issuance is excluded from the measured path, while the per-request active-user database recheck remains in it. The nearby-donor endpoint (radius 20 km, limit 100) was pre-warmed before each trial with an identical query, so cached trials serve a repeated query—the hospital refresh pattern the cache exists for. A test-only preload that bypasses the cache accessor produced the uncached ablation with all other middleware identical. Across all 27 trials there were zero transport errors, timeouts, or non-2xx responses.

Query analysis. The exact service SQL—the same text the API executes—was run under EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) three times at radius 2 km and 20 km. A controlled index ablation repeated the runs with enable_indexscan and enable_bitmapscan toggled off, estimating the effect of index-based access on identical data and text; these toggles disable index and bitmap scans generally, not only idx_donor_geo.

**API Performance**

The load test results can be found in Table III. The root endpoint, which performs authentication but not the donor search request, provides the application layer minimum of 3,496–4,116 requests/second with an average latency in the single-digit millisecond range. The nearby-donor endpoint explains the use of caching: without it, it operates at only 36.6 requests/second on one connection, with average latency of 26.7 ms, similar to about 29 ms SQL execution time, and is saturated at around 69 requests/second due to concurrency queuing behind per-request database access. With caching, the same endpoint processes 990–1,664 requests/second, which is 22–27 times throughput increase, while worst-case P99 latency decreases from 545 ms to 30 ms at 25 concurrent connections. Caching is critical when searching multiple times because ranking is calculated only once, and then returned from JSON object. For example, according to a systematic review of mobile donor search latency, it takes between 145 and 500 ms [3] under various circumstances, which is indicative only.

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

Fig. 3 plots this paired throughput: the cache lifts the matching endpoint by an order of magnitude at every concurrency level while the bypassed variant stays flat.

![Fig. 3. Nearby-donor throughput with the process-local cache enabled versus bypassed; bars show the mean of three 5 s trials and whiskers ±1 standard deviation (data of Table III).](figs/throughput.png)

**Query Plans and the Index Ablation**

Table IV summarizes EXPLAIN ANALYZE medians. At 2 km the bounding box is selective: the composite index idx_donor_geo gives 3,078 bitmap keys, and the heap scan gives 2,508 rows after the filtering on city and exact cutoff excludes 570, with execution time coming at 6.6–6.9 ms. The force index off option increases the execution time of the same query to 8.3 ms, a penalty of 17% for scanning the full set of 20,126 donors, a real yet small improvement, because the users table will be scanned anyway. At 20 km, the planner wisely chooses not to use the index—the box covers most of the data in the single city dataset, so sequential scans of 20,126 donor and 20,217 user rows give 25–29 ms, and the index adds overhead without providing selectivity, which is proven by the ablation (25.2 vs. 26.5 ms). The index works best when the radius is selective with respect to the data; the single-city synthetic dataset is non-selective on large radii by design, a drawback of the test rather than the index. The test itself independently verified those figures (6.6 ms for 2 km radius, bitmap execution; 29.2 ms for 20 km radius, with warm buffer and no disk accesses).

**TABLE IV — EXPLAIN ANALYZE Medians (service SQL, 3 trials)**

| Query | Median (ms) | Plan shape |
|---|---|---|
| 2 km, index on | 6.9 | Bitmap Index Scan idx_donor_geo → hash join |
| 2 km, index off | 8.3 | Seq Scan donors (20,126 rows) → hash join |
| 20 km, index on | 26.5 | Seq Scan donors + Seq Scan users |
| 20 km, index off | 25.2 | Seq Scan donors + Seq Scan users |

Fig. 4 plots these paired medians: the index wins only where the radius is selective, and the planner drops it at 20 km.

![Fig. 4. Index ablation: median EXPLAIN ANALYZE execution time of the service SQL with the composite donor-search index enabled and disabled; whiskers span the minimum and maximum of the three trials (data of Table IV).](figs/index_ablation.png)

These are "cached" workloads—steady-state figures showing how fast this system will handle queries if you pre-warm the cache with this particular query (the same set of coordinates), and repeat the same query over and over again throughout your test. Nearly every query during these tests was a cache hit on the same key. It's meant to show the performance characteristics for this workload—in particular, the performance characteristic when hitting an already-refreshed-in-the-cache query about hospitals—but not general production scalability. This doesn't tell us much about what happens during misses, nor does it tell us anything about how things behave when we use different kinds of query keys, nor does it indicate how things scale when using multiple instances of the service. If your actual usage involves lots of unique requests (as opposed to repeating the same request over and over), then your cache won't fill up as quickly as it did in these tests and you'll get fewer hits from the cache.

**The Historical ~60 ms Observation**

According to project record data from the same development phase as the above experiments, this particular query class – donors grouped by their blood type and location with great-circle distance calculated using SQL – took around 60 ms in the development testing environment; this was called an unindexed baseline where the execution plan mainly consisted of scanning the donor table. However, this plan output was not saved along with the state of the data set and buffer, hence cannot be used for comparisons with the above measurements since it cannot even be said to have been done on the same exact data set; nevertheless, it can be used to illustrate the cost function of the unindexed scan over the candidate set.

## 5) Conclusion and Future Enhancement

This paper presents BloodLink, a role-based web platform designed to manage emergency blood requests and coordinate interactions among donors, hospitals, blood banks, camp organizers, and administrators. The platform integrates the functionality of request management using the two-tiered process of discovering the donor, bounded index-based fan-out, and radius-based matching, including the defined priority algorithm and stored matches, alongside the functionalities of inventory, component, expiry, camp management, scheduled notifications, certificate verification, admin-facility verification with content moderation, and analytics with three export formats. The ephemeral data is stored using an optional layer of Redis, where the only persistent database is PostgreSQL, and security includes the use of JWT, OTP verification, bcrypt, role-based authorization, and session revocation.

The benchmarking demonstrates 990 to 1,664 requests/s against the process-local-cached matching endpoint vs. 36.6 to 68.6 for the cacheless version, and 6.9 ms to match queries through the use of the composite donor search index at selective radii, and planner behavior and index performance demonstrated via an ablation study; all numbers are based on a colocated loopback test harness on synthetic data and represent benchmark results, not production capacity estimates. Upcoming work will involve rebenchmarking on multiple cities with spatial indexes, outcome-driven ranking with the forecast model, fail-safe distributed control, and operational hardening as per the following. BloodLink thus establishes a benchmarkable framework for organizing emergency blood donations.

**Limitations.** The dataset is synthetic and homogeneous—all 20,126 donors are O+ in one city—so wide-radius non-selectivity and bitmap effectiveness are properties of this data; diverse multi-city distributions must be re-measured. Tests ran on loopback with application, database, and load generator on one small host, without TLS or network jitter, and with Redis disabled; these figures are not production capacity estimates, and cluster-shared Redis caching was not benchmarked. The frontend is a standalone demonstration client, and evaluation covers the API, not browser-integrated flows. Matching is decision support over profile flags: it cannot verify a donor's true availability or fitness to donate, performs no clinical screening, and ranks within a single blood group only—no cross-group compatibility matrix is modelled. The priority score has not been validated against real response outcomes. Security controls degrade fail-open during Redis outages (Section 3). SMS and email delivery require production gateway credentials. There is no automated request expiry (stale OPEN requests are closed manually), no QR encoding for certificates (verification is by code), no bundled backup/restore tooling, and only heuristic demand estimates—none of these is claimed as a completed feature.

Moreover, these numbers represent the hit path during a pre-warmed, repeated single-key query. They don't represent other traffic patterns—or even what happens during a miss.

**Future Work.** In priority order: re-run the evaluation on multi-group, multi-city datasets with a PostGIS-backed spatial index to replace bounding-box pre-filtering; validate the priority score against observed donor-response data and, once longitudinal demand accumulates, train an XGBoost forecasting/ranking model as scoped in the project's ML roadmap; redesign rate limiting and denylisting to fail closed for clustered deployments; add automatic stale-request expiry, QR codes for certificates, and scheduled PostgreSQL backups with restore drills; conduct a usability study with hospital and donor users; and integrate production messaging gateways. Native background location is deliberately out of scope for the web platform.

## 6) Funding Statement

There is no fund received for this article.

## 7) Data Availability

The benchmark harness, raw latency records, and database query plans are retained alongside the project code. All source code, SQL migrations, the synthetic-donor dataset generator, and the raw benchmark records (results.json, results-uncached.json, index-ablation.json) are available in the GitHub repository: https://github.com/Sravan2402/blood-link

## 8) Conflict of Interest

The authors declare that there is no conflict of interest.

## 9) References

[1] A. M. Mostafa, A. E. Youssef, and G. Alshorbagy, "A framework for a smart social blood donation system based on mobile cloud computing," Health Informatics—An International Journal, vol. 3, no. 4, pp. 1–10, 2014. [Online]. https://airccse.org/journal/hiij/Current2014.html

[2] K. Swetha and V. Bhavani, "Smart blood bank management based on GPS," International Journal of Food and Nutritional Sciences, vol. 8, no. 2, pp. 434–442, 2019. [Online]. http://ijfans.org/index.php/Journal/article/view/769

[3] L. Li, M. Valero, R. Keyser, A. M. Ukuku, and D. Zheng, "Mobile applications for encouraging blood donation: A systematic review and case study," Digital Health, vol. 9, 2023. [Online]. https://doi.org/10.1177/20552076231203603

[4] E. Ghimire, G. Sinha, R. Kasaudhan, and R. Barai, "Blood delivery management system using Google Map – Blood Hub," 2024. [Online]. https://www.researchgate.net/publication/381917179

[5] D. Vikkiramapandian, M. Ajay, R. Chowmyan, and A. Ganesh Kumar, "Real-time blood donor prediction and campaign optimization using DNN-autoencoder and MERN architecture," in Proc. Int. Conf. on Self Sustainable Artificial Intelligence Systems (ICSSAS), 2025. [Online]. https://icssat.com/2025/presententation-schedule.html

[6] A. Srivastava, S. Jain, P. Sharma, S. Srivastava, and T. Gangadhar, "Rakt Setu: An integrated mobile platform for expediting blood donation and request management," in Proc. 9th Int. Conf. on Inventive Computation Technologies (ICICT), Kirtipur, Nepal, 2026, pp. 786–792. [Online]. https://doi.org/10.1109/ICICT68280.2026

[7] M. Nabil, R. Ihab, H. El Masry, S. Said, and S. Youssef, "A Web-based blood donation and Medical Monitoring System Integrating Cloud services and Mobile Application," J. Phys.: Conf. Ser., vol. 1447, no. 1, art. 012001, 2020. [Online]. https://doi.org/10.1088/1742-6596/1447/1/012001

[8] H. D. Das, R. U. Ahmed, N. Smrity, and L. Islam, "BDonor: A geo-localised blood donor management system using mobile crowdsourcing," in Proc. 2020 IEEE 9th Int. Conf. on Communication Systems and Network Technologies (CSNT), Gwalior, India, 2020, pp. 313–317. [Online]. https://doi.org/10.1109/CSNT48778.2020.9115776

[9] S. Parikh, P. Kathiria, Y. Vaghela, H. Shah, and D. Dholakiya, "A geo-location based mobile service that dynamically locates and notifies the nearest blood donors for blood donation during medical emergencies," International Journal of Computer Applications, vol. 88, no. 3, pp. 33–39, 2014. [Online]. https://www.ijcaonline.org/archives/volume88/number3/15335-3669/

[10] V. Kamble, G. Chaudhari, and P. Thakur, "Location Based Blood Donor Finding System," Int. J. Res. Appl. Sci. Eng. Technol. (IJRASET), vol. 12, no. 6, 2024. [Online]. https://www.ijraset.com/research-paper/location-based-blood-donor-finding-system

[11] S. Yuan, S. Chang, K. Uyeno, G. Almquist, and S. Wang, "Blood donation mobile applications: are donors ready?," Transfusion, vol. 56, no. 3, pp. 614–621, 2016. [Online]. https://doi.org/10.1111/trf.13387

[12] S. Mahadevan, S. Poornima, K. Tripathi, and M. Pushpalatha, "A survey on machine learning algorithms for the blood donation supply chain," J. Phys.: Conf. Ser., vol. 1362, no. 1, art. 012124, 2019. [Online]. https://doi.org/10.1088/1742-6596/1362/1/012124

[13] G. Bawankar, S. Raut, D. Sharnagate, K. Bhoyar, and T. Shende, "Review on development of blood management system application using machine learning techniques," Int. J. Res. Appl. Sci. Eng. Technol. (IJRASET), 2024. [Online]. https://www.ijraset.com/research-paper/development-of-blood-management-system-application

[14] A. C. Teena, K. Sankar, and S. Kannan, "A study on blood bank management," Middle-East J. Sci. Res., vol. 19, no. 8, pp. 1123–1126, 2014. https://www.idosi.org/mejsr/mejsr19(8)14.htm

[15] R. S. Sandhu, E. J. Coyne, H. L. Feinstein, and C. E. Youman, "Role-based access control models," IEEE Computer, vol. 29, no. 2, pp. 38–47, 1996. [Online]. https://doi.org/10.1109/2.485845
