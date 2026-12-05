const { Pool } = require("pg");
const dotenv = require("dotenv");

dotenv.config();

/**
 * Connection strategy:
 * - DATABASE_URL (Supabase / Neon / Render / any hosted Postgres) wins when
 *   present — this is the production path. SSL is enabled automatically for
 *   hosted providers (they require it) unless DB_SSL=false.
 * - Otherwise the discrete DB_HOST / DB_PORT / DB_USER / DB_PASSWORD /
 *   DB_NAME variables are used (local PostgreSQL default).
 *
 * Pool sizing: PGPOOL_MAX defaults to 20. Under high concurrency raise it
 * together with the database's max_connections (e.g. Supabase nano allows
 * ~60, Neon scale allows more). pool.query reuses idle clients; long-running
 * transactions use pool.connect() and MUST release().
 */
function buildConfig() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const needsSsl =
      process.env.DB_SSL === "true" ||
      (!/localhost|127\.0\.0\.1/.test(url) && process.env.DB_SSL !== "false");
    return {
      connectionString: url,
      max: Number(process.env.PGPOOL_MAX || 20),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    };
  }
  return {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "bloodlink",
    max: Number(process.env.PGPOOL_MAX || 20),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };
}

const pool = new Pool(buildConfig());

// A idle client error must not crash the process (network blips happen).
pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL pool error:", err.message);
});

module.exports = pool;
