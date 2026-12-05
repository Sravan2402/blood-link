#!/usr/bin/env node
/**
 * One-off normalization for databases that still carry the interim
 * `blood_request_matches.priority` column name (rename → priority_score).
 * Safe to run repeatedly: exits cleanly when nothing needs changing.
 */
const pool = require("../config/db");

async function run() {
  const check = await pool.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_name = 'blood_request_matches' AND column_name IN ('priority','priority_score')
     ORDER BY column_name`,
  );
  const names = check.rows.map((r) => r.column_name);
  if (names.includes("priority") && !names.includes("priority_score")) {
    await pool.query("ALTER TABLE blood_request_matches RENAME COLUMN priority TO priority_score");
    console.log("renamed priority → priority_score");
  } else if (names.includes("priority") && names.includes("priority_score")) {
    await pool.query("ALTER TABLE blood_request_matches DROP COLUMN priority");
    console.log("dropped redundant interim column priority");
  } else {
    console.log("nothing to fix:", names.join(", ") || "no columns found");
  }
  await pool.end();
}

run().catch((e) => { console.error(e.message); process.exit(1); });
