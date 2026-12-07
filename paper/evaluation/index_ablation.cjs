#!/usr/bin/env node
/**
 * Controlled DB ablation for the paper:
 *  A. nearby service SQL (city + bounding box + exact cutoff, ORDER BY, LIMIT)
 *     at radius 2 km and 20 km, with the composite index enabled vs disabled
 *     (SET enable_indexscan/enable_bitmapscan = off).
 *  B. progressive-routine SQL (great-circle computed for every eligible donor
 *     of the blood group, no bounding box) — the query shape behind the
 *     historical ~60 ms development observation.
 * 3 trials each, EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON).
 * Reads PG settings from server/.env silently; writes index-ablation.json.
 */
const path = require('path');
const fs = require('fs');
const { Client } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'pg'));

// silent dotenv load of server/.env
try {
  const envPath = path.join(__dirname, '..', '..', 'server', '.env');
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
} catch (e) { /* fall back to process env */ }

const NEARBY = `
  SELECT * FROM (
    SELECT d.donor_id, d.user_id, u.full_name, d.blood_group, d.city,
           d.latitude, d.longitude,
           (6371 * acos(LEAST(1, GREATEST(-1,
             cos(radians($1)) * cos(radians(d.latitude)) *
             cos(radians(d.longitude) - radians($2)) +
             sin(radians($1)) * sin(radians(d.latitude))
           )))) AS distance_km
    FROM donors d JOIN users u ON d.user_id = u.user_id
    WHERE d.blood_group = $3 AND d.city = $4
      AND d.available_for_requests = true AND d.eligibility_status = true
      AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL
      AND d.latitude  BETWEEN $1 - ($5 / 111.0) AND $1 + ($5 / 111.0)
      AND d.longitude BETWEEN $2 - ($5 / (111.0 * cos(radians($1))))
                           AND $2 + ($5 / (111.0 * cos(radians($1))))
  ) AS nearby
  WHERE distance_km <= $5
  ORDER BY distance_km ASC LIMIT $6`;

const PROGRESSIVE = `
  SELECT * FROM (
    SELECT d.donor_id, u.full_name, d.blood_group, d.city,
           d.latitude, d.longitude, d.last_donation_date,
           d.alcohol_consumed_recently,
           (6371 * acos(LEAST(1, GREATEST(-1,
             cos(radians($1)) * cos(radians(d.latitude)) *
             cos(radians(d.longitude) - radians($2)) +
             sin(radians($1)) * sin(radians(d.latitude))
           )))) AS distance_km
    FROM donors d JOIN users u ON d.user_id = u.user_id
    WHERE d.blood_group = $3
      AND d.available_for_requests = true AND d.eligibility_status = true
      AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL
  ) AS nearby
  WHERE distance_km <= $4`;

(async () => {
  const client = new Client({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  await client.connect();

  const h = await client.query(
    `SELECT (SELECT COUNT(*)::int FROM donors) AS donors,
            (SELECT COUNT(*)::int FROM donors
              WHERE blood_group='O+' AND available_for_requests
                AND eligibility_status AND latitude IS NOT NULL) AS eligible_o,
            (SELECT city FROM donors WHERE latitude IS NOT NULL LIMIT 1) AS city,
            (SELECT latitude::float8 FROM hospitals WHERE latitude IS NOT NULL LIMIT 1) AS hosp_lat,
            (SELECT longitude::float8 FROM hospitals WHERE latitude IS NOT NULL LIMIT 1) AS hosp_lng`);
  const meta = h.rows[0];
  console.log('meta', JSON.stringify(meta));

  const out = { measured_at: new Date().toISOString(), meta, runs: [] };

  async function run(label, sql, args, opts) {
    const trials = [];
    for (let i = 1; i <= 3; i++) {
      if (opts.indexOff) {
        await client.query('SET enable_indexscan = off');
        await client.query('SET enable_bitmapscan = off');
      } else {
        await client.query('SET enable_indexscan = on');
        await client.query('SET enable_bitmapscan = on');
      }
      const r = await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sql, args);
      const plan = r.rows[0]['QUERY PLAN'][0];
      const nodes = [];
      (function walk(n) { nodes.push(n['Node Type'] + (n['Relation Name'] ? ':' + n['Relation Name'] : '')); (n['Plans'] || []).forEach(walk); })(plan.Plan);
      trials.push({
        trial: i,
        execution_ms: plan['Execution Time'],
        planning_ms: plan['Planning Time'],
        top_nodes: nodes.slice(0, 10),
      });
      console.log(label, i, plan['Execution Time'] + ' ms', nodes.slice(0, 6).join(' | '));
    }
    out.runs.push({ label, index_enabled: !opts.indexOff, trials });
  }

  const R = meta.hosp_lat, L = meta.hosp_lng;
  // A1: service query @2 km, index ON
  await run('nearby_2km_index_on', NEARBY, [R, L, 'O+', meta.city, 2, 100], {});
  // A2: service query @2 km, index OFF  (controlled before/after)
  await run('nearby_2km_index_off', NEARBY, [R, L, 'O+', meta.city, 2, 100], { indexOff: true });
  // A3: service query @20 km, index ON
  await run('nearby_20km_index_on', NEARBY, [R, L, 'O+', meta.city, 20, 100], {});
  // A4: service query @20 km, index OFF
  await run('nearby_20km_index_off', NEARBY, [R, L, 'O+', meta.city, 20, 100], { indexOff: true });
  // B: progressive routine shape (no bounding box) @20 km
  await run('progressive_20km_index_on', PROGRESSIVE, [R, L, 'O+', 20], {});
  await run('progressive_20km_index_off', PROGRESSIVE, [R, L, 'O+', 20], { indexOff: true });

  await client.query('SET enable_indexscan = on');
  await client.query('SET enable_bitmapscan = on');
  await client.end();
  fs.writeFileSync(path.join(__dirname, 'index-ablation.json'), JSON.stringify(out, null, 2) + '\n');
  console.log('saved index-ablation.json');
})().catch(e => { console.error(e); process.exit(1); });
