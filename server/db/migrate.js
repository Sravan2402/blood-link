#!/usr/bin/env node
/**
 * Migration runner — applies server/db/migrations/*.sql in filename order,
 * tracking applied files in schema_migrations. Idempotent + safe to re-run.
 *
 * Works with DATABASE_URL (Supabase/Neon/local) or discrete DB_* vars.
 */
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

async function run() {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename   VARCHAR(120) PRIMARY KEY,
    applied_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
  )`);

  const dir = path.join(__dirname, "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied = new Set(
    (await pool.query("SELECT filename FROM schema_migrations")).rows.map(
      (r) => r.filename,
    ),
  );

  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [file],
      );
      await client.query("COMMIT");
      console.log("✅ applied", file);
      ran += 1;
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("❌ failed", file, "-", err.message);
      process.exitCode = 1;
      throw err;
    } finally {
      client.release();
    }
  }
  console.log(
    ran === 0
      ? "✅ schema already up to date"
      : `✅ ${ran} migration(s) applied`,
  );
  await pool.end();
}

run().catch((err) => {
  console.error("Migration run failed:", err.message);
  process.exit(1);
});
