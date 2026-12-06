import autocannon from "autocannon";
import { Client } from "pg";

const BASE = "http://127.0.0.1:5002";
const S = Date.now().toString(36) + "L";
async function req(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let json; try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
async function createUser(role, f) {
  const reg = await req("POST", "/api/auth/register", { body: { role, password: "Str0ngPass!23", ...f } });
  if (!reg.json?.verification?.devCode) {
    console.log("REGISTER RESPONSE:", reg.status, JSON.stringify(reg.json)?.slice(0, 300));
    throw new Error("no devCode");
  }
  await req("POST", "/api/auth/verify/email", { body: { email: f.email, role, code: reg.json.verification.devCode } });
  const p = await req("POST", "/api/auth/verify/phone/request", { body: { email: f.email, role } });
  if (!p.json?.devCode) console.log("PHONE REQ:", p.status, JSON.stringify(p.json)?.slice(0, 200));
  await req("POST", "/api/auth/verify/phone", { body: { email: f.email, role, code: p.json.devCode } });
  const l = await req("POST", "/api/auth/login", { body: { email: f.email, password: "Str0ngPass!23", role } });
  if (!l.json?.token) { console.log("LOGIN:", l.status, JSON.stringify(l.json)?.slice(0, 200)); throw new Error("no token"); }
  return l.json.token;
}
const hospital = await createUser("HOSPITAL", { full_name: "Load Hospital", email: `load-h-${S}@x.dev`, phone: "+919622220001", hospital_name: "Load Hospital", registration_number: `LH-${S}` });
await req("PUT", "/api/auth/profile", { token: hospital, body: { latitude: 17.4235, longitude: 78.4450, city: "Ibrahimpatnam" } });
// verification gate: the facility must be verified before it can post requests
const ltAdmin = await createUser("ADMIN", { full_name: "Load Admin", email: `load-a-${S}@x.dev`, phone: "+919622220099" });
const ltFac = await req("GET", "/api/hospitals/me", { token: hospital });
await req("PATCH", "/api/admin/facilities/verify", { token: ltAdmin, body: { actor_role: "HOSPITAL", facility_id: ltFac.json.hospital?.hospital_id, status: "APPROVED", verified_via: "ABDM_HFR", abdm_facility_id: `HFR-LT-${S}` } });
// seed 400 donors with coords so the geo query does real work
const client = new Client({ connectionString: "postgres://postgres:sravan@127.0.0.1:55432/bloodlink" });
await client.connect();
const { rows: existing } = await client.query(`SELECT COUNT(*)::int AS n FROM donors WHERE blood_group='O+' AND city='Ibrahimpatnam' AND latitude IS NOT NULL`);
if (existing[0].n < 20000) {
  // deterministic seed rows; safe to re-run (email conflicts are skipped)
  await client.query(`
    INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, phone_verified, verification_started_at)
    SELECT 'Geo Donor ' || g, 'geo' || g || '@seed.local', '+9197' || lpad(g::text, 8, '0'),
           '$2b$10$CwTycUXWue0Thq9StjUM0uJ8DsQAG0hV.GUIlzy9AvRctIjXL3tAe', 'DONOR', true, true, NOW()
    FROM generate_series(1, 20000) g
    ON CONFLICT (email) DO NOTHING`);
  await client.query(`
    INSERT INTO donors (user_id, blood_group, city, latitude, longitude, available_for_requests, eligibility_status)
    SELECT u.user_id, 'O+', 'Ibrahimpatnam', 17.38 + (u.user_id % 40) * 0.0025, 78.42 + (u.user_id % 35) * 0.0025, true, true
    FROM users u WHERE u.role='DONOR' AND u.email LIKE 'geo%@seed.local' AND NOT EXISTS (
      SELECT 1 FROM donors d WHERE d.user_id = u.user_id)`);
}
const seeded = await client.query(`SELECT COUNT(*)::int AS n FROM donors WHERE blood_group='O+' AND city='Ibrahimpatnam' AND latitude IS NOT NULL`);
console.log("geo donors in db:", seeded.rows[0].n);
const br = await req("POST", "/api/blood-requests", { token: hospital, body: { blood_group: "O+", units_required: 1, patient_name: "Load Patient", city: "Ibrahimpatnam", hospital_address: "Load Hospital", urgency: "HIGH", required_before: new Date(Date.now()+86400e3).toISOString() } });
if (br.status !== 201) { console.log("create failed:", br.status, JSON.stringify(br.json)); process.exit(1); }
const requestId = br.json.data.request_id;
const near = await req("GET", `/api/blood-requests/${requestId}/nearby-donors?radius=20`, { token: hospital });
console.log(`geo donors ready; nearby matches: ${near.json.donors?.length}`);

// EXPLAIN check on the geo query
const exp = await client.query(`EXPLAIN (ANALYZE, BUFFERS) SELECT d.donor_id, d.user_id, (6371*acos(LEAST(1,GREATEST(-1,cos(radians(17.4235))*cos(radians(d.latitude))*cos(radians(d.longitude)-radians(78.445))+sin(radians(17.4235))*sin(radians(d.latitude)))))) AS distance_km FROM donors d JOIN users u ON d.user_id=u.user_id WHERE d.blood_group='O+' AND d.city='Ibrahimpatnam' AND d.available_for_requests=true AND d.eligibility_status=true AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL AND d.latitude BETWEEN 17.4235-0.18 AND 17.4235+0.18 AND d.longitude BETWEEN 78.445-(0.18/111.0*cos(radians(17.4235))) AND 78.445+(0.18/111.0*cos(radians(17.4235)))`);
const planText = exp.rows.map(r => r["QUERY PLAN"]).join("\n");
const execMs = (planText.match(/Execution Time: ([\d.]+) ms/) || [])[1];
const node = planText.split("\n").find(l => /Index Scan|Bitmap|Seq Scan/.test(l));
console.log("EXPLAIN execution time:", execMs ? execMs + " ms" : "n/a");
console.log("plan node:", node ? node.trim().slice(0, 110) : "n/a");
await client.end();

function run(name, opts) {
  return new Promise((resolve) => {
    autocannon({ url: BASE + opts.url, connections: opts.connections, duration: opts.duration, headers: opts.headers ? { Authorization: `Bearer ${opts.headers}` } : {}, title: name }, (err, result) => {
      resolve(result);
    });
  });
}
console.log("\n── load tests ──");
for (const c of [1, 10, 25]) {
  const r = await run(`root@${c}`, { url: "/", connections: c, duration: 5 });
  console.log(`root      c=${String(c).padStart(2)}  req/s=${Math.round(r.requests.average)}  avg=${r.latency.average.toFixed(2)}ms  p99=${r.latency.p99}ms`);
}
for (const c of [1, 10, 25]) {
  const r = await run(`nearby@${c}`, { url: `/api/blood-requests/${requestId}/nearby-donors?radius=20`, connections: c, duration: 5, headers: hospital });
  console.log(`nearby    c=${String(c).padStart(2)}  req/s=${Math.round(r.requests.average)}  avg=${r.latency.average.toFixed(2)}ms  p99=${r.latency.p99}ms  errors=${r.errors} non2xx=${r.non2xx}`, JSON.stringify(r.statusCodeStats || {}));
}
