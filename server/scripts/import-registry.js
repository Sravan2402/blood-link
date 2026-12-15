#!/usr/bin/env node
/**
 * Import a PMJAY empanelled-hospital export into registry_hospitals.
 *
 *   node scripts/import-registry.js <export.csv> [source=PMJAY]
 *   npm run import:registry -- path/to/export.csv
 *
 * Getting the CSV (free, no API key):
 *   1. Open https://hospitals.pmjay.gov.in and search (e.g. by state).
 *   2. Click "Export to Excel".
 *   3. Open the file in Excel/Google Sheets → File → Save As → CSV
 *      (comma delimited).
 *
 * Recognised columns (case-insensitive, first match wins):
 *   name    — Hospital Name / Facility Name / Name        (required)
 *   city    — City / District                            (optional)
 *   state   — State                                      (optional)
 *   phone   — Phone / Mobile / Contact                   (optional)
 *   empanel — Empanelment ID / UID / Hospital ID / Reg No (optional)
 *
 * Re-running the same file skips existing rows (idempotent).
 */
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");
const { normalizeName } = require("../services/registryService");

/** Minimal RFC-4180-ish CSV parser (quotes, escaped quotes, CRLF). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field); field = "";
    } else if (ch === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function findColumn(headers, pattern) {
  return headers.findIndex((h) => pattern.test(h.trim().toLowerCase()));
}

async function main() {
  const file = process.argv[2];
  const source = (process.argv[3] || "PMJAY").toUpperCase();
  if (!file) {
    console.error("Usage: node scripts/import-registry.js <export.csv> [source]");
    process.exit(1);
  }
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) {
    console.error("File not found:", abs);
    process.exit(1);
  }

  const rows = parseCsv(fs.readFileSync(abs, "utf8"));
  if (rows.length < 2) {
    console.error("CSV has no data rows.");
    process.exit(1);
  }

  const headers = rows[0];
  const iName = findColumn(headers, /hospital\s*name|facility\s*name|^name$|hospital$/);
  const iCity = findColumn(headers, /city|district/);
  const iState = findColumn(headers, /^state$|state\s*name/);
  const iPhone = findColumn(headers, /phone|mobile|contact/);
  const iEmp = findColumn(headers, /empanel|uid|hospital\s*id|registration/);
  if (iName === -1) {
    console.error("No name column found. Headers were:", headers.join(" | "));
    process.exit(1);
  }

  let imported = 0;
  let skipped = 0;
  let blank = 0;
  for (const r of rows.slice(1)) {
    const name = (r[iName] || "").trim();
    if (!name) { blank++; continue; }
    const city = iCity !== -1 ? (r[iCity] || "").trim() : "";
    const state = iState !== -1 ? (r[iState] || "").trim() : "";
    const phone = iPhone !== -1 ? (r[iPhone] || "").trim() : "";
    const empanel = iEmp !== -1 ? (r[iEmp] || "").trim() : "";
    const norm = normalizeName(name);
    if (!norm) { blank++; continue; }

    const dup = await pool.query(
      `SELECT 1 FROM registry_hospitals
        WHERE source = $1 AND name_norm = $2 AND COALESCE(city, '') = $3`,
      [source, norm, city],
    );
    if (dup.rowCount > 0) { skipped++; continue; }

    await pool.query(
      `INSERT INTO registry_hospitals
         (source, facility_name, name_norm, city, state, phone, empanelment_id)
       VALUES ($1, $2, $3, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, ''), NULLIF($7, ''))`,
      [source, name, norm, city, state, phone, empanel],
    );
    imported++;
  }

  const total = await pool.query(
    "SELECT COUNT(*)::int AS n FROM registry_hospitals WHERE source = $1",
    [source],
  );
  console.log(
    `✅ ${imported} imported, ${skipped} duplicates skipped, ${blank} blank` +
    ` — registry now holds ${total.rows[0].n} ${source} facilities`,
  );
  await pool.end();
}

main().catch((err) => {
  console.error("❌ import failed:", err.message);
  process.exit(1);
});
