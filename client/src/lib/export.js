// Client-side report export helpers: CSV, Excel-compatible, and print-to-PDF.
// No backend needed — exports run entirely in the browser.

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(value) {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// rows: array of objects; columns: [{ key, label }]
export function downloadCSV(filename, rows, columns) {
  const cols = columns || Object.keys(rows[0] || {}).map((k) => ({ key: k, label: k }));
  const header = cols.map((c) => escapeCsv(c.label)).join(",");
  const body = rows.map((r) => cols.map((c) => escapeCsv(r[c.key])).join(",")).join("\n");
  download(filename, new Blob([`\uFEFF${header}\n${body}`], { type: "text/csv;charset=utf-8" }));
}

// Excel opens a .xls HTML table seamlessly — keeps formatting like bold headers.
export function downloadExcel(filename, rows, columns, title = "Report") {
  const cols = columns || Object.keys(rows[0] || {}).map((k) => ({ key: k, label: k }));
  const html = `<html><head><meta charset="utf-8" /></head><body>
    <h3>${escapeHtml(title)}</h3>
    <table border="1"><thead><tr>${cols
      .map((c) => `<th style="background:#B3261E;color:#fff">${escapeHtml(c.label)}</th>`)
      .join("")}</tr></thead>
      <tbody>${rows
        .map(
          (r) =>
            `<tr>${cols
              .map((c) => `<td>${escapeHtml(r[c.key])}</td>`)
              .join("")}</tr>`,
        )
        .join("")}</tbody></table></body></html>`;
  download(filename, new Blob([html], { type: "application/vnd.ms-excel" }));
}

// Opens a print-friendly window — the browser's "Save as PDF" produces the PDF.
export function printReport(title, rows, columns, subtitle = "") {
  const cols = columns || Object.keys(rows[0] || {}).map((k) => ({ key: k, label: k }));
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) return false;
  win.document.write(`<html><head><title>${escapeHtml(title)}</title>
    <style>
      body { font-family: Inter, system-ui, sans-serif; padding: 28px; color: #242424; }
      h1 { font-size: 20px; margin: 0 0 4px; color: #B3261E; }
      p { color: #777; margin: 0 0 18px; font-size: 12px; }
      table { border-collapse: collapse; width: 100%; font-size: 12px; }
      th { background: #B3261E; color: #fff; text-align: left; padding: 8px 10px; }
      td { border-bottom: 1px solid #E5E0DE; padding: 8px 10px; }
      tr:nth-child(even) td { background: #F7F5F4; }
    </style></head><body>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(subtitle)} · Generated ${new Date().toLocaleString()} · BloodLink</p>
    <table><thead><tr>${cols
      .map((c) => `<th>${escapeHtml(c.label)}</th>`)
      .join("")}</tr></thead>
    <tbody>${rows
      .map((r) => `<tr>${cols.map((c) => `<td>${escapeHtml(r[c.key])}</td>`).join("")}</tr>`)
      .join("")}</tbody></table>
    <script>window.onload = () => window.print();</script>
    </body></html>`);
  win.document.close();
  return true;
}
