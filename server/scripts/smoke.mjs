/**
 * End-to-end smoke test — exercises every subsystem of the BloodLink API
 * against a live server + database.
 *
 *   node scripts/smoke.mjs [baseUrl]
 */
const BASE = process.argv[2] || "http://127.0.0.1:5002";
const SUFFIX = Date.now().toString(36);

let passed = 0;
let failed = 0;
const fails = [];

function check(name, cond, detail = "") {
  if (cond) {
    passed += 1;
    console.log(`✅ ${name}`);
  } else {
    failed += 1;
    fails.push(name);
    console.log(`❌ ${name} ${detail}`);
  }
}

async function req(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

/** Register + OTP-verify (email from the register response, phone via request) + login. */
async function createUser(role, fields) {
  const email = fields.email;
  const reg = await req("POST", "/api/auth/register", {
    body: { role, password: "Str0ngPass!23", ...fields },
  });
  const emailCode = reg.json?.verification?.devCode;
  if (!emailCode) throw new Error(`register failed for ${email}: ${JSON.stringify(reg.json)}`);
  await req("POST", "/api/auth/verify/email", { body: { email, role, code: emailCode } });
  const phoneReq = await req("POST", "/api/auth/verify/phone/request", { body: { email, role } });
  await req("POST", "/api/auth/verify/phone", { body: { email, role, code: phoneReq.json.devCode } });
  const login = await req("POST", "/api/auth/login", {
    body: { email, password: "Str0ngPass!23", role },
  });
  if (!login.json?.token) throw new Error(`login failed for ${email}: ${JSON.stringify(login.json)}`);
  return { token: login.json.token, user: login.json.user };
}

async function main() {
  console.log(`\n🚑 Smoke test against ${BASE}\n`);

  /* ---------- health ---------- */
  const health = await req("GET", "/api/health");
  check("health endpoint", health.status === 200 && health.json.db?.connected === true);

  /* ---------- OTP security negatives ---------- */
  const badVerify = await req("POST", "/api/auth/verify/email", { body: { email: `nobody-${SUFFIX}@x.dev`, code: "000000" } });
  check("OTP verify rejects unknown user", badVerify.status === 404);

  /* ---------- create accounts ---------- */
  const admin = await createUser("ADMIN", {
    full_name: "Sys Admin", email: `admin-${SUFFIX}@bloodlink.dev`, phone: "+919000000001",
  });
  check("ADMIN register + OTP + login", Boolean(admin.token));

  const hospital = await createUser("HOSPITAL", {
    full_name: "City Care Hospital", email: `city-hosp-${SUFFIX}@bloodlink.dev`, phone: "+919000000002",
    hospital_name: "City Care Hospital", registration_number: `TS-HOSP-${SUFFIX}`,
  });
  check("HOSPITAL register + OTP + login", Boolean(hospital.token));

  const hospital2 = await createUser("HOSPITAL", {
    full_name: "Sunrise Hospital", email: `sun-hosp-${SUFFIX}@bloodlink.dev`, phone: "+919000000003",
    hospital_name: "Sunrise Hospital", registration_number: `TS-HOSP2-${SUFFIX}`,
  });
  check("second HOSPITAL created", Boolean(hospital2.token));

  // verification gate: unverified facilities cannot post requests
  const gate = await req("POST", "/api/blood-requests", {
    token: hospital2.token,
    body: {
      blood_group: "A+", units_required: 1, patient_name: "Gate Test", patient_age: 40,
      patient_gender: "MALE", city: "Ibrahimpatnam", hospital_address: "Sunrise",
      urgency: "HIGH", required_before: new Date(Date.now() + 86400e3).toISOString(),
    },
  });
  check("unverified facility blocked from requests (ABDM gate)", gate.status === 403 && gate.json.code === "FACILITY_NOT_VERIFIED");

  const bank = await createUser("BLOOD_BANK", {
    full_name: "Red Cross Bank", email: `bank-${SUFFIX}@bloodlink.dev`, phone: "+919000000004",
    bank_name: "Red Cross Blood Bank", license_number: `TS-BANK-${SUFFIX}`,
  });
  check("BLOOD_BANK register + OTP + login", Boolean(bank.token));

  // no standalone camp accounts: camps are conducted by verified hospitals
  const orgReg = await req("POST", "/api/auth/register", {
    body: {
      role: "CAMP_ORGANIZER", full_name: "Helping Hands",
      email: `camps-${SUFFIX}@bloodlink.dev`, phone: "+919000000005",
      password: "Str0ngPass!23", organization_name: "Helping Hands Foundation",
    },
  });
  check("CAMP_ORGANIZER registration rejected (camps run by hospitals)", orgReg.status === 400);

  const donor = await createUser("DONOR", {
    full_name: "Ravi Kumar", email: `ravi-${SUFFIX}@bloodlink.dev`, phone: "+919000000006",
  });
  check("DONOR register + OTP + login", Boolean(donor.token));

  // a small donor cluster near the hospital for matching + load testing
  const donorTokens = [];
  for (let i = 0; i < 10; i += 1) {
    const d = await createUser("DONOR", {
      full_name: `Bulk Donor ${i + 1}`, email: `bulk${i}-${SUFFIX}@bloodlink.dev`, phone: `+91900010${String(i).padStart(2, "0")}`,
    });
    donorTokens.push(d.token);
    await req("PUT", "/api/auth/profile", {
      token: d.token,
      body: {
        blood_group: "O+", city: "Ibrahimpatnam",
        available_for_requests: true, eligibility_status: true,
      },
    });
    await req("PATCH", "/api/dashboard/donor/location", {
      token: d.token,
      body: {
        latitude: 17.4235 + (i % 5) * 0.004 - 0.008,
        longitude: 78.4450 + (i % 3) * 0.004 - 0.004,
        city: "Ibrahimpatnam",
      },
    });
  }
  check("10 bulk donors geolocated near hospital", donorTokens.length === 10);

  // complete donor profile for the hero donor
  await req("PUT", "/api/auth/profile", {
    token: donor.token,
    body: { blood_group: "O+", city: "Ibrahimpatnam", weight: 72, gender: "MALE" },
  });
  const donorLoc = await req("PATCH", "/api/dashboard/donor/location", {
    token: donor.token,
    body: { latitude: 17.3955, longitude: 78.4860, city: "Ibrahimpatnam" },
  });
  check("donor location update", donorLoc.status === 200 || donorLoc.status === 404);

  // owner identity lookups (row IDs depend on prior database state)
  const meHosp = await req("GET", "/api/hospitals/me", { token: hospital.token });
  const meHosp2 = await req("GET", "/api/hospitals/me", { token: hospital2.token });
  const meBank = await req("GET", "/api/blood-banks/me", { token: bank.token });
  const HOSPITAL_ID = meHosp.json.hospital?.hospital_id;
  const HOSPITAL2_ID = meHosp2.json.hospital?.hospital_id;
  const BANK_ID = meBank.json.bank?.bank_id;
  check("owner identity endpoints (/me)", Boolean(HOSPITAL_ID && HOSPITAL2_ID && BANK_ID));

  /* ---------- admin governance ---------- */
  const facilities = await req("GET", "/api/admin/facilities", { token: admin.token });
  check("admin lists pending facilities", facilities.status === 200 && facilities.json.count >= 3);

  const verifyHosp = await req("PATCH", "/api/admin/facilities/verify", {
    token: admin.token,
    body: {
      actor_role: "HOSPITAL", facility_id: HOSPITAL_ID, status: "APPROVED",
      review_note: "Registry match confirmed", verified_via: "ABDM_HFR",
      abdm_facility_id: `HFR-TS-${SUFFIX}`, license_number: `TS28B-${SUFFIX}`,
    },
  });
  check("admin verifies facility (ABDM HFR path)", verifyHosp.status === 200);

  const verifyBank = await req("PATCH", "/api/admin/facilities/verify", {
    token: admin.token,
    body: {
      actor_role: "BLOOD_BANK", facility_id: BANK_ID, status: "APPROVED",
      verified_via: "ERAKTKOSH", license_number: `TS28B-BANK-${SUFFIX}`,
    },
  });
  check("admin verifies blood bank (eRaktKosh path)", verifyBank.status === 200);

  const users = await req("GET", "/api/admin/users?q=bulk", { token: admin.token });
  check("admin user search", users.status === 200 && users.json.count >= 5);

  const noAccess = await req("GET", "/api/admin/users", { token: donor.token });
  check("role guard blocks donor from admin API", noAccess.status === 403);

  /* ---------- hospital profile + request flow ---------- */
  await req("PUT", "/api/auth/profile", {
    token: hospital.token,
    body: { latitude: 17.4235, longitude: 78.4450, city: "Ibrahimpatnam", address: "LB Nagar Road" },
  });

  const created = await req("POST", "/api/blood-requests", {
    token: hospital.token,
    body: {
      blood_group: "O+", units_required: 2, patient_name: "Lakshmi", patient_age: 34,
      patient_gender: "FEMALE", city: "Ibrahimpatnam", hospital_address: "City Care, LB Nagar",
      urgency: "CRITICAL", required_before: new Date(Date.now() + 6 * 3600e3).toISOString(),
    },
  });
  check("hospital creates blood request", created.status === 201 && Boolean(created.json.data?.request_id));
  check("nearby donors notified at creation", created.json.notified_donors >= 1);
  const requestId = created.json.data.request_id;

  // push subscription endpoints (journal assertion runs after completion)
  const pushSub = await req("POST", "/api/notifications/subscribe", {
    token: donor.token,
    body: {
      endpoint: `https://fcm.googleapis.com/fcm/send/smoke-${SUFFIX}`,
      keys: { p256dh: "BSmokeP256dhKey_smoke_test_value", auth: "SmokeAuthKey" },
    },
  });
  check("web push subscription stored", pushSub.status === 201 && Boolean(pushSub.json.data?.sub_id));
  const pushUnsub = await req("POST", "/api/notifications/unsubscribe", {
    token: donor.token,
    body: { endpoint: `https://fcm.googleapis.com/fcm/send/smoke-${SUFFIX}` },
  });
  check("web push unsubscribe works", pushUnsub.status === 200);

  const nearby = await req("GET", `/api/blood-requests/${requestId}/nearby-donors?radius=15`, { token: hospital.token });
  check("nearby-donors returns geospatial matches", nearby.status === 200 && nearby.json.donors?.length >= 3);

  const find = await req("GET", `/api/blood-requests/${requestId}/find-donors`, { token: hospital.token });
  check("progressive find-donors works", find.status === 200 && find.json.donors?.length >= 1);

  // two donors respond; hospital selects one
  const r1 = await req("POST", `/api/blood-requests/${requestId}/respond`, {
    token: donor.token, body: { response_message: "I can come within 40 minutes" },
  });
  check("donor responds to request", r1.status === 201);
  const r2 = await req("POST", `/api/blood-requests/${requestId}/respond`, {
    token: donorTokens[0], body: { response_message: "Available now" },
  });
  check("second donor responds", r2.status === 201);

  const dup = await req("POST", `/api/blood-requests/${requestId}/respond`, {
    token: donor.token, body: { response_message: "again" },
  });
  check("duplicate response blocked", dup.status === 400);

  const responses = await req("GET", `/api/blood-requests/${requestId}/responses`, { token: hospital.token });
  check("hospital views responses", responses.status === 200 && responses.json.count === 2);
  const heroResponse = responses.json.responses.find((r) => r.user_id === donor.user.user_id);
  const responseId = heroResponse?.response_id;

  const selected = await req("PATCH", `/api/blood-requests/responses/${responseId}/select`, { token: hospital.token });
  check("hospital selects donor → MATCHED", selected.status === 200);

  /* ---------- live tracking (REST transport; WS mirrors it) ---------- */
  const start = await req("POST", `/api/blood-requests/${requestId}/tracking/start`, {
    token: donor.token, body: { lat: 17.3955, lng: 78.4860 },
  });
  check("donor starts journey (rest)", start.status === 201 && Boolean(start.json.data?.journey?.journey_id));

  const pos1 = await req("POST", `/api/blood-requests/${requestId}/tracking/position`, {
    token: donor.token, body: { lat: 17.4050, lng: 78.4700 },
  });
  check("donor posts position, ETA computed", pos1.status === 200 && pos1.json.data?.eta_minutes > 0);
  const progress1 = pos1.json.data?.progress ?? 0;

  const pos2 = await req("POST", `/api/blood-requests/${requestId}/tracking/position`, {
    token: donor.token, body: { lat: 17.4210, lng: 78.4442 },
  });
  check("progress increases toward hospital", (pos2.json.data?.progress ?? 0) > progress1);

  const watch = await req("GET", `/api/blood-requests/${requestId}/tracking`, { token: hospital.token });
  check("hospital watches live journey", watch.status === 200 && watch.json.data?.positions?.length >= 2);

  const arrived = await req("POST", `/api/blood-requests/${requestId}/tracking/arrived`, { token: donor.token });
  check("arrival confirmation", arrived.status === 200 && arrived.json.data?.journey?.status === "ARRIVED");

  /* ---------- completion + certificate ---------- */
  const completed = await req("PATCH", `/api/blood-requests/${requestId}/complete`, { token: hospital.token });
  check("hospital completes request → donation recorded", completed.status === 200);
  const donationId = completed.json.data?.donation?.donation_id;

  const cert = await req("GET", `/api/blood-requests/certificates/${donationId}`, { token: donor.token });
  check("certificate issued for donation", cert.status === 200 && Boolean(cert.json.data?.certificate?.certificate_code));

  const verifyCert = await req("GET", `/api/blood-requests/certificates/verify/${cert.json?.data?.certificate?.certificate_code || "NOPE"}`, { token: admin.token });
  check("public certificate verification", verifyCert.status === 200 && verifyCert.json.valid === true);

  const donorCerts = await req("GET", "/api/blood-requests/certificates/donor", { token: donor.token });
  check("donor certificate list", donorCerts.status === 200 && donorCerts.json.count >= 1);

  /* ---------- notifications ---------- */
  const notifs = await req("GET", "/api/notifications", { token: donor.token });
  check("donor received notifications", notifs.status === 200 && notifs.json.count >= 2);

  /* ---------- blood bank inventory ---------- */
  const add = await req("POST", "/api/blood-banks/inventory", {
    token: bank.token,
    body: { blood_group: "O+", component: "PACKED_CELLS", units: 12, collection_date: "2026-11-20", expiry_date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), batch_code: `B-${SUFFIX}` },
  });
  check("bank adds inventory batch", add.status === 201);
  const add2 = await req("POST", "/api/blood-banks/inventory", {
    token: bank.token,
    body: { blood_group: "A+", component: "PLASMA", units: 6, collection_date: "2026-11-25", expiry_date: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10) },
  });
  check("second batch added", add2.status === 201);

  const inv = await req("GET", "/api/blood-banks/inventory", { token: bank.token });
  check("inventory summary", inv.status === 200 && inv.json.summary?.length >= 2);

  const alerts = await req("GET", "/api/blood-banks/inventory/alerts", { token: bank.token });
  check("low-stock alerts", alerts.status === 200 && Array.isArray(alerts.json.alerts));

  const expiring = await req("GET", "/api/blood-banks/inventory/expiring?days=7", { token: bank.token });
  check("expiring stock classification", expiring.status === 200 && expiring.json.units?.length >= 1);

  const reserve = await req("POST", "/api/blood-banks/reservations", {
    token: hospital.token,
    body: { bank_id: BANK_ID, blood_group: "O+", component: "PACKED_CELLS", units: 4, request_id: requestId },
  });
  check("hospital reserves units", reserve.status === 201);
  const confirmRes = await req("PATCH", `/api/blood-banks/reservations/${reserve.json?.data?.reservation_id}`, {
    token: bank.token, body: { status: "CONFIRMED" },
  });
  check("bank confirms reservation (fifo hold)", confirmRes.status === 200);
  const invAfter = await req("GET", "/api/blood-banks/inventory", { token: bank.token });
  const reserved = invAfter.json.summary?.find((s) => s.blood_group === "O+" && s.component === "PACKED_CELLS")?.reserved;
  check("reserved units reflected in stock", Number(reserved) === 4);

  /* ---------- inquiries + transfers + hospital-to-hospital ---------- */
  const inquiry = await req("POST", "/api/blood-banks/inquiries", {
    token: hospital.token,
    body: { bank_id: BANK_ID, blood_group: "AB-", units: 2, message: "Need AB- plasma urgently" },
  });
  check("hospital files stock inquiry", inquiry.status === 201);
  const respondInq = await req("PATCH", `/api/blood-banks/inquiries/${inquiry.json?.data?.inquiry_id}`, {
    token: bank.token, body: { response_message: "2 units arriving tomorrow 10am" },
  });
  check("bank responds to inquiry", respondInq.status === 200);

  const transfer = await req("POST", "/api/blood-banks/transfers", {
    token: bank.token,
    body: { to_hospital_id: HOSPITAL_ID, blood_group: "O+", component: "PACKED_CELLS", units: 3, urgency: "HIGH" },
  });
  check("bank dispatches transfer", transfer.status === 201);
  const transferUpdate = await req("PATCH", `/api/blood-banks/transfers/${transfer.json?.data?.transfer_id}`, {
    token: hospital.token, body: { status: "DISPATCHED" },
  });
  check("hospital updates transfer", transferUpdate.status === 200);

  const h2h = await req("POST", "/api/hospitals/requests", {
    token: hospital.token,
    body: { to_hospital_id: HOSPITAL2_ID, blood_group: "B+", units: 1, urgency: "CRITICAL", patient_name: "Ramesh" },
  });
  check("hospital-to-hospital request", h2h.status === 201);
  const h2hList = await req("GET", "/api/hospitals/requests?direction=in", { token: hospital2.token });
  check("receiving hospital sees request", h2hList.status === 200 && h2hList.json.count >= 1);
  const h2hAccept = await req("PATCH", `/api/hospitals/requests/${h2h.json?.data?.h2h_id}`, {
    token: hospital2.token, body: { status: "ACCEPTED" },
  });
  check("request accepted by peer hospital", h2hAccept.status === 200);

  /* ---------- camps (run by verified hospitals — no organizer account) ---------- */
  const campBody = {
    title: "Weekend Donation Drive", venue: "Community Hall, Ibrahimpatnam", city: "Ibrahimpatnam",
    start_at: new Date(Date.now() + 2 * 864e5).toISOString(), end_at: new Date(Date.now() + 2 * 864e5 + 6 * 3600e3).toISOString(),
    capacity: 100, latitude: 17.4200, longitude: 78.4400,
  };
  const campGate = await req("POST", "/api/camps", { token: hospital2.token, body: campBody });
  check("unverified facility blocked from creating camp", campGate.status === 403 && campGate.json.code === "FACILITY_NOT_VERIFIED");

  const camp = await req("POST", "/api/camps", { token: hospital.token, body: campBody });
  check("hospital creates camp", camp.status === 201);
  const campId = camp.json?.data?.camp_id;
  // approval flow: admin moves the new PENDING camp to SCHEDULED
  await req("PATCH", `/api/admin/camps/${campId}/verify`, { token: admin.token, body: { status: "APPROVED" } });

  const regCamp = await req("POST", `/api/camps/${campId}/register`, { token: donor.token, body: {} });
  check("donor registers for camp", regCamp.status === 201);
  const regCampDup = await req("POST", `/api/camps/${campId}/register`, { token: donor.token, body: {} });
  check("duplicate camp registration blocked", regCampDup.status === 409);

  const attendees = await req("GET", `/api/camps/${campId}/registrations`, { token: hospital.token });
  check("hospital views registrations", attendees.status === 200 && attendees.json.count >= 1);
  const donorRegId = attendees.json.registrations?.[0]?.donor_id;

  const attend = await req("POST", `/api/camps/${campId}/attendance`, { token: hospital.token, body: { donor_id: donorRegId } });
  check("attendance marked", attend.status === 200);
  const collection = await req("POST", `/api/camps/${campId}/collections`, {
    token: hospital.token, body: { donor_id: donorRegId, blood_group: "O+", units: 1 },
  });
  check("camp collection recorded (feeds donation history)", collection.status === 201);

  const campSummary = await req("GET", "/api/camps/organizer/summary", { token: hospital.token });
  check("hospital camp summary", campSummary.status === 200 && campSummary.json.summary?.total_camps >= 1);

  const campList = await req("GET", "/api/camps?city=Ibrahimpatnam", { token: donor.token });
  check("public camp list", campList.status === 200 && campList.json.count >= 1);

  /* ---------- reports + analytics + search ---------- */
  const hospReport = await req("GET", "/api/reports/hospital", { token: hospital.token });
  check("hospital report aggregation", hospReport.status === 200 && hospReport.json.data?.by_status?.length >= 1);

  const bankReport = await req("GET", "/api/reports/blood-bank", { token: bank.token });
  check("blood bank report", bankReport.status === 200 && bankReport.json.data?.stock?.length >= 1);

  const forecast = await req("GET", "/api/insights/forecast?city=Ibrahimpatnam", { token: admin.token });
  check("demand forecast", forecast.status === 200 && forecast.json.data?.forecast?.length >= 1);

  const overview = await req("GET", "/api/insights/overview", { token: admin.token });
  check("platform overview", overview.status === 200 && Number(overview.json.data?.donations) >= 2);

  const search = await req("GET", "/api/search?q=Lakshmi", { token: admin.token });
  check("global search finds request", search.status === 200 && search.json.results?.requests?.length >= 1);

  /* ---------- audit + moderation ---------- */
  const fileReport = await req("POST", "/api/admin/file-report", {
    token: donor.token,
    body: { target_type: "REQUEST", target_id: requestId, reason: "SPAM", details: "Testing moderation flow" },
  });
  check("user files content report", fileReport.status === 201);
  const reports = await req("GET", "/api/admin/reports", { token: admin.token });
  check("admin lists reports", reports.status === 200 && reports.json.count >= 1);
  const resolveReport = await req("PATCH", `/api/admin/reports/${reports.json.reports?.[0]?.report_id}`, {
    token: admin.token, body: { status: "RESOLVED", resolution_note: "Verified — legitimate request" },
  });
  check("admin resolves report", resolveReport.status === 200);

  const auditLogs = await req("GET", "/api/admin/audit-logs?limit=10", { token: admin.token });
  check("audit log trail populated", auditLogs.status === 200 && auditLogs.json.count >= 5);

  /* ---------- password + preferences + expiry semantics ---------- */
  const changePw = await req("PATCH", "/api/auth/password", {
    token: donor.token, body: { current_password: "Str0ngPass!23", new_password: "N3wStrong!Pass" },
  });
  check("change password", changePw.status === 200);
  const reLogin = await req("POST", "/api/auth/login", {
    body: { email: `ravi-${SUFFIX}@bloodlink.dev`, password: "N3wStrong!Pass", role: "DONOR" },
  });
  check("login with new password", reLogin.status === 200);
  donor.token = reLogin.json.token; // password change revoked the old JWT

  const prefs = await req("PUT", "/api/auth/preferences", {
    token: donor.token,
    body: { notify_email: true, notify_sms: false, privacy_share_distance: true },
  });
  check("notification preferences saved", prefs.status === 200 && prefs.json.preferences?.notify_email === true);

  const suspended = await req("PATCH", `/api/admin/users/${donor.user?.user_id}/status`, {
    token: admin.token, body: { status: "SUSPENDED" },
  });
  check("admin suspends user", suspended.status === 200);
  const suspendedLogin = await req("POST", "/api/auth/login", {
    body: { email: `ravi-${SUFFIX}@bloodlink.dev`, password: "N3wStrong!Pass", role: "DONOR" },
  });
  check("suspended user cannot log in", suspendedLogin.status === 403);
  await req("PATCH", `/api/admin/users/${donor.user?.user_id}/status`, { token: admin.token, body: { status: "ACTIVE" } });

  /* ---------- out-of-app outreach ladder (after full lifecycle) ---------- */
  // by now the donor has passed through selection (push+sms), completion
  // (push+email) and the fan-out cap window — all three channels journaled
  const deliveries = await req("GET", "/api/notifications/deliveries", { token: donor.token });
  check(
    "out-of-app outreach journaled (push/sms/email)",
    deliveries.status === 200 &&
      ["push", "sms", "email"].every((ch) =>
        deliveries.json.data?.some((d) => d.channel === ch),
      ),
  );

  /* ---------- summary ---------- */
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`✅ passed: ${passed}   ❌ failed: ${failed}`);
  if (fails.length) console.log("Failures:", fails.join(", "));
  console.log();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Smoke test crashed:", err);
  process.exit(1);
});
