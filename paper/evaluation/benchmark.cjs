// Reproduce the paper's revision measurements against a LOCAL TEST DATABASE.
// Start server separately with REDIS_URL=false RATE_LIMIT_GLOBAL=0 SCHEDULER_ENABLED=0.
// cd server && npm install --no-save autocannon
// node paper/evaluation/benchmark.cjs (from repository root)
// No fixture writes, schema changes, secrets, or bearer tokens are saved.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { createRequire } = require('module');
const req = createRequire(path.resolve(__dirname, '../../server/package.json'));
req('dotenv').config({ path: path.resolve(__dirname, '../../server/.env'), quiet: true });
const { Client } = req('pg');
const jwt = req('jsonwebtoken');
const autocannon = req('autocannon');
const base = process.env.BENCH_BASE || 'http://127.0.0.1:5003';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error('Local test server required');
const client = new Client(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {
  host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
});
(async () => {
  await client.connect();
  const counts = (await client.query('SELECT count(*)::int AS total, count(*) FILTER (WHERE blood_group=\'O+\' AND available_for_requests AND eligibility_status)::int AS eligible_o_positive FROM donors')).rows[0];
  const fixture = (await client.query(`SELECT br.request_id, h.user_id, h.latitude, h.longitude, h.city, br.blood_group
    FROM blood_requests br JOIN hospitals h USING(hospital_id) JOIN users u ON u.user_id=h.user_id
    WHERE h.latitude IS NOT NULL AND h.longitude IS NOT NULL AND h.verified AND u.status='ACTIVE'
    AND br.blood_group='O+' ORDER BY br.request_id DESC LIMIT 1`)).rows[0];
  if (!fixture) throw Error('Seeded verified hospital/request required');
  // Local test fixture token: normal middleware still verifies signature + active DB user.
  const token = jwt.sign({ user_id: fixture.user_id, role: 'HOSPITAL' }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const sql = `SELECT * FROM (SELECT d.donor_id, d.user_id, u.full_name, u.phone, u.email,
    d.blood_group, d.city, d.latitude, d.longitude,
    6371*acos(LEAST(1,GREATEST(-1,cos(radians($1))*cos(radians(d.latitude))*cos(radians(d.longitude)-radians($2))+sin(radians($1))*sin(radians(d.latitude))))) AS distance_km
    FROM donors d JOIN users u ON d.user_id=u.user_id
    WHERE d.blood_group=$3 AND d.city=$4 AND d.available_for_requests=true AND d.eligibility_status=true
    AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL
    AND d.latitude BETWEEN $1-($5/111.0) AND $1+($5/111.0)
    AND d.longitude BETWEEN $2-($5/(111.0*cos(radians($1)))) AND $2+($5/(111.0*cos(radians($1))))
    ) nearby WHERE distance_km<=$5 ORDER BY distance_km ASC LIMIT $6`;
  const output = {
    measured_at: new Date().toISOString(),
    environment: { kernel: os.release(), arch: os.arch(), cpu: os.cpus()[0].model, logical_cpus: os.cpus().length,
      memory_bytes: os.totalmem(), node: process.version, postgres: (await client.query('SHOW server_version')).rows[0].server_version,
      express: req('express/package.json').version, autocannon: req('autocannon/package.json').version },
    counts, conditions: { duration_s: 5, trials: 3, connections: [1,10,25], pipelining: 1,
      radius_km: 20, limit: 100, redis: false, global_rate_limit: false, scheduler: false,
      cache: process.env.BENCH_UNCACHED ? 'bypassed by test-only no-cache.cjs preload' : 'process-local LRU, 10-second TTL; prewarm before each nearby trial; identical query',
      http: 'loopback HTTP/1.1, no TLS, no browser', fixture_token: 'locally signed for existing synthetic hospital; issuance excluded' },
    query: sql, plans: [], api: [],
  };
  for (const radius of [2,20]) {
    const args=[+fixture.latitude,+fixture.longitude,fixture.blood_group,fixture.city,radius,100];
    for(let trial=1;trial<=3;trial++) {
      const plan=(await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,args)).rows[0]['QUERY PLAN'][0];
      output.plans.push({radius_km:radius,trial,plan});
    }
  }
  await client.end();
  for (const endpoint of (process.env.BENCH_UNCACHED ? ['nearby'] : ['root','nearby'])) for (const c of [1,10,25]) for(let trial=1;trial<=3;trial++) {
    const url=base+(endpoint==='root'?'/':`/api/blood-requests/${fixture.request_id}/nearby-donors?radius=20&limit=100`);
    const headers=endpoint==='root'?{}:{Authorization:`Bearer ${token}`};
    if(endpoint==='nearby') {const warm=await fetch(url,{headers}); if(!warm.ok)throw Error('Prewarm failed '+warm.status); const j=await warm.json(); if(!j.donors?.length)throw Error('No matching donors');}
    const r=await new Promise((resolve,reject)=>autocannon({url,headers,connections:c,duration:5,pipelining:1},(e,r)=>e?reject(e):resolve(r)));
    const row={endpoint,connections:c,trial,rps:r.requests.average,latency:r.latency,errors:r.errors,timeouts:r.timeouts,non2xx:r.non2xx,statusCodeStats:r.statusCodeStats};
    output.api.push(row);
    console.log(endpoint,c,trial,JSON.stringify({rps:row.rps,avg:r.latency.average,p99:r.latency.p99,max:r.latency.max,errors:r.errors,non2xx:r.non2xx}));
  }
  fs.writeFileSync(path.join(__dirname,process.env.BENCH_UNCACHED ? 'results-uncached.json' : 'results.json'),JSON.stringify(output,null,2)+'\n');
})().catch(e=>{console.error(e.message);process.exit(1)});
