// Boots a throwaway PostgreSQL for sandbox verification (not needed in prod).
const EmbeddedPostgres = require("embedded-postgres").default;
const DATA_DIR = process.env.PGDATA_DIR || "/tmp/bl-pgdata";

(async () => {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: "postgres",
    password: "sravan",
    port: 55432,
    persistent: false,
  });
  try {
    await pg.initialise();
  } catch (err) {
    if (!String(err.message).includes("exists")) throw err;
  }
  await pg.start();
  try {
    await pg.createDatabase("bloodlink");
    console.log("created database bloodlink");
  } catch (err) {
    if (!String(err.message).includes("exists")) throw err;
  }
  console.log("embedded PG ready on 127.0.0.1:55432");
  setInterval(() => {}, 1 << 30); // keep alive
})().catch((err) => {
  console.error("embedded PG failed:", err.message);
  process.exit(1);
});
