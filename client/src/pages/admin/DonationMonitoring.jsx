import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  DemoNotice,
  EmptyState,
  SectionHeader,
  StatCard,
  ExportBar,
  StatusBadge,
} from "../../components/ui";
import { FilterSelect, SearchBar, usePagination } from "../../components/kit";
import { bloodGroupColor, formatDateTime } from "../../lib/constants";
import { campDonations } from "../../lib/mockData";

const NOW = Date.now();

const DEMO_DONATIONS = [
  { id: "dn-100", donor: "Ravi Kumar", group: "O+", hospital: "City Care Hospital", source: "HOSPITAL REQUEST", units: 1, at: new Date(NOW - 4 * 3600e3).toISOString(), status: "COMPLETED" },
  { id: "dn-101", donor: "Priya Sharma", group: "A+", hospital: "Apollo Heart Institute", source: "HOSPITAL REQUEST", units: 1, at: new Date(NOW - 1 * 86400e3).toISOString(), status: "COMPLETED" },
  { id: "dn-102", donor: "Ramesh", group: "O+", hospital: "Winter Camp (Warangal)", source: "CAMP", units: 1, at: "2026-10-18T10:15:00Z", status: "COMPLETED" },
  { id: "dn-103", donor: "Sita", group: "A+", hospital: "Winter Camp (Warangal)", source: "CAMP", units: 1, at: "2026-10-18T11:02:00Z", status: "COMPLETED" },
  { id: "dn-104", donor: "Gopal", group: "B+", hospital: "Red Life Blood Bank", source: "WALK-IN", units: 1, at: "2026-11-22T10:15:00Z", status: "COMPLETED" },
  { id: "dn-105", donor: "Meena", group: "O+", hospital: "City Care Hospital", source: "HOSPITAL REQUEST", units: 1, at: new Date(NOW - 3600e3).toISOString(), status: "IN_PROGRESS" },
];

// Donation Monitoring — platform-wide donation feed for administrators.
export default function DonationMonitoring() {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");

  const all = [...DEMO_DONATIONS, ...campDonations.map((c) => ({
    id: c.id,
    donor: c.donorName,
    group: c.bloodGroup,
    hospital: "Winter Camp (Warangal)",
    source: "CAMP",
    units: c.units,
    at: c.donatedAt,
    status: "COMPLETED",
  }))];

  const filtered = useMemo(
    () =>
      all.filter((d) => {
        const s = search.toLowerCase();
        const match =
          !s ||
          d.donor?.toLowerCase().includes(s) ||
          d.hospital?.toLowerCase().includes(s) ||
          d.group?.toLowerCase().includes(s);
        return match && (!source || d.source === source);
      }),
    [all, search, source], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const { page, setPage, pageSize, total, paged } = usePagination(filtered, 8);

  const rows = filtered.map((d) => ({
    id: d.id,
    donor: d.donor || "—",
    group: d.group,
    hospital: d.hospital,
    source: d.source,
    units: d.units,
    date: formatDateTime(d.at),
    status: d.status,
  }));

  const columns = [
    { key: "id", label: "ID" },
    { key: "donor", label: "Donor" },
    { key: "group", label: "Group" },
    { key: "hospital", label: "Facility" },
    { key: "source", label: "Source" },
    { key: "units", label: "Units" },
    { key: "date", label: "Date" },
    { key: "status", label: "Status" },
  ];

  const unitsTotal = filtered.reduce((a, d) => a + (d.units || 1), 0);

  return (
    <div className="page">
      <SectionHeader
        title="Donation Monitoring"
        subtitle="Platform-wide donation activity across hospitals, camps, and walk-ins."
      />

      <DemoNotice endpoint="GET /api/admin/donations">
        Aggregated from existing demo data until the monitoring endpoint is implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Donations (view)" value={filtered.length} icon="🩸" tone="primary" />
        <StatCard label="Units collected" value={unitsTotal} icon="🧪" tone="success" />
        <StatCard label="Camps source" value={all.filter((d) => d.source === "CAMP").length} icon="🎪" tone="info" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <SearchBar value={search} onChange={setSearch} placeholder="Search donor, facility, group…" />
        <FilterSelect label="Source" value={source} onChange={setSource} options={["HOSPITAL REQUEST", "CAMP", "WALK-IN"]} allLabel="All sources" />
        <ExportBar rows={rows} columns={columns} name="donation-monitoring" title="Platform Donation Monitoring" />
      </div>

      {paged.length === 0 ? (
        <EmptyState icon="📭" title="No donations found" message="No records match this filter." />
      ) : (
        <Card className="table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th><th>Donor</th><th>Group</th><th>Facility</th><th>Source</th><th>Units</th><th>Date</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((d) => (
                  <tr key={d.id}>
                    <td>{d.id}</td>
                    <td><strong>{d.donor || "—"}</strong></td>
                    <td><span className="blood-pill-sm" style={{ color: bloodGroupColor(d.group) }}>🩸 {d.group}</span></td>
                    <td>{d.hospital}</td>
                    <td><Badge tone={d.source === "CAMP" ? "info" : d.source === "CAMP" ? "info" : "neutral"}>{d.source}</Badge></td>
                    <td>{d.units}</td>
                    <td>{formatDateTime(d.at)}</td>
                    <td><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="pagination-wrap">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</Button>
        <span>Page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span>
        <Button variant="secondary" size="sm" disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage(page + 1)}>Next →</Button>
      </div>
    </div>
  );
}
