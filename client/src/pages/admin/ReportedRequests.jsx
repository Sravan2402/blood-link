import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  Field,
  SectionHeader,
  StatCard,
  Badge,
} from "../../components/ui";
import { Modal, SearchBar, FilterSelect, usePagination } from "../../components/kit";
import { formatDateTime } from "../../lib/constants";

const DEMO_REPORTS = [
  {
    id: "r-1",
    requestRef: "#5012",
    hospital: "City Care Hospital",
    reportedBy: "Donor — Ravi Kumar",
    reason: "FALSE_URGENCY",
    detail: "Request was marked CRITICAL but the surgery is elective next week.",
    at: new Date(Date.now() - 3 * 3600e3).toISOString(),
    status: "REVIEWING",
  },
  {
    id: "r-2",
    requestRef: "#4988",
    hospital: "Sunshine Multispeciality",
    reportedBy: "Donor — Anjali Verma",
    reason: "SPAM",
    detail: "Same patient request re-posted four times in two hours.",
    at: new Date(Date.now() - 9 * 3600e3).toISOString(),
    status: "REVIEWING",
  },
  {
    id: "r-3",
    requestRef: "#4970",
    hospital: "Regional Trauma Centre",
    reportedBy: "Blood Bank — Red Life",
    reason: "DONOR_MISCONDUCT",
    detail: "Selected donor never arrived and is unreachable since.",
    at: new Date(Date.now() - 27 * 3600e3).toISOString(),
    status: "RESOLVED",
  },
  {
    id: "r-4",
    requestRef: "#4955",
    hospital: "Hope Clinic",
    reportedBy: "System — fraud heuristics",
    reason: "RAPID_REQUESTS",
    detail: "11 requests created in 1 hour from a newly registered hospital.",
    at: new Date(Date.now() - 2 * 86400e3).toISOString(),
    status: "RESOLVED",
  },
];

export default function ReportedRequests() {
  const { notify } = useToast();
  const [reports, setReports] = useState(DEMO_REPORTS);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [investigating, setInvestigating] = useState(null);
  const [note, setNote] = useState("");

  const filtered = useMemo(
    () =>
      reports.filter((r) => {
        const s = search.toLowerCase();
        const matches =
          !s ||
          r.hospital.toLowerCase().includes(s) ||
          r.requestRef.includes(s) ||
          r.reason.toLowerCase().includes(s);
        return matches && (!status || r.status === status);
      }),
    [reports, search, status],
  );

  const { page, setPage, pageSize, total, paged } = usePagination(filtered, 5);

  const openCount = reports.filter((r) => r.status === "REVIEWING").length;

  const resolve = (report, outcome) => {
    setReports((prev) =>
      prev.map((r) => (r.id === report.id ? { ...r, status: outcome, resolutionNote: note } : r)),
    );
    notify(
      outcome === "RESOLVED"
        ? `Report on ${report.requestRef} marked resolved.`
        : `Report on ${report.requestRef} dismissed.`,
      "success",
    );
    setInvestigating(null);
    setNote("");
  };

  return (
    <div className="page">
      <SectionHeader
        title="Reported Requests"
        subtitle="Investigate flagged blood requests and take moderation action."
      />

      <DemoNotice endpoint="GET /api/admin/reports/requests">
        Reported-request records are simulated until the moderation endpoints are implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Open reports" value={openCount} icon="🚩" tone="danger" />
        <StatCard label="Resolved" value={reports.length - openCount} icon="✅" tone="success" />
        <StatCard label="Total reports" value={reports.length} icon="📋" tone="primary" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <SearchBar value={search} onChange={setSearch} placeholder="Search hospital, request #, reason…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={["REVIEWING", "RESOLVED"]} />
      </div>

      {paged.length === 0 ? (
        <EmptyState icon="🚩" title="No reports" message="Nothing matches this view — the platform looks clean." />
      ) : (
        <div className="request-list">
          {paged.map((r) => (
            <Card key={r.id} className="request-card">
              <div className="request-card__head">
                <Badge tone={r.status === "REVIEWING" ? "warning" : "success"}>{r.status}</Badge>
                <Badge tone="neutral">{r.reason.replace(/_/g, " ")}</Badge>
                <span className="request-card__time">{formatDateTime(r.at)}</span>
              </div>
              <div className="request-card__body">
                <h3 className="request-card__title">
                  Request {r.requestRef} · {r.hospital}
                </h3>
                <p className="request-card__address">{r.detail}</p>
                <div className="request-card__meta">
                  <span>👤 Reported by {r.reportedBy}</span>
                </div>
              </div>
              <div className="request-card__footer">
                <Button size="sm" onClick={() => { setInvestigating(r); setNote(""); }}>
                  Investigate
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="pagination-wrap">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</Button>
        <span>Page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span>
        <Button variant="secondary" size="sm" disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage(page + 1)}>Next →</Button>
      </div>

      {investigating && (
        <Modal
          title={`Investigate report — Request ${investigating.requestRef}`}
          onClose={() => setInvestigating(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setInvestigating(null)}>Close</Button>
              <Button variant="secondary" onClick={() => resolve(investigating, "RESOLVED")}>
                Mark resolved
              </Button>
              <Button variant="danger" onClick={() => resolve(investigating, "DISMISSED")}>
                Dismiss report
              </Button>
            </>
          }
        >
          <div className="detail-grid">
            <div className="detail-row"><span className="detail-row__label">Hospital</span><span className="detail-row__value">{investigating.hospital}</span></div>
            <div className="detail-row"><span className="detail-row__label">Reason</span><span className="detail-row__value">{investigating.reason.replace(/_/g, " ")}</span></div>
            <div className="detail-row"><span className="detail-row__label">Reported by</span><span className="detail-row__value">{investigating.reportedBy}</span></div>
            <div className="detail-row"><span className="detail-row__label">Filed</span><span className="detail-row__value">{formatDateTime(investigating.at)}</span></div>
          </div>
          <p className="request-card__address" style={{ margin: "10px 0 14px" }}>{investigating.detail}</p>
          <Field label="Moderator note (stored with the audit trail)">
            <textarea
              className="input"
              rows={3}
              placeholder="What did you find and what action was taken?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </Modal>
      )}
    </div>
  );
}
