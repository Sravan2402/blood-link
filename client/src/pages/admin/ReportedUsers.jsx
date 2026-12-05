import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import {
  Badge,
  Button,
  Card,
  DemoNotice,
  EmptyState,
  Field,
  SectionHeader,
  StatCard,
} from "../../components/ui";
import { Modal as KitModal, ConfirmDialog, SearchBar, FilterSelect, usePagination } from "../../components/kit";
import { formatDateTime } from "../../lib/constants";

const NOW = Date.now();

const DEMO_REPORTS = [
  { id: "u-1", user: "spam-account-42", role: "DONOR", reportedBy: "City Care Hospital", reason: "FAKE_RESPONSES", detail: "Accepted 3 requests and never appeared.", at: new Date(NOW - 2 * 3600e3).toISOString(), status: "REVIEWING" },
  { id: "u-2", user: "quickrequest-clinic", role: "HOSPITAL", reportedBy: "System — heuristics", reason: "RAPID_REQUESTS", detail: "14 requests in one hour, 12 cancelled.", at: new Date(NOW - 7 * 3600e3).toISOString(), status: "REVIEWING" },
  { id: "u-3", user: "donor-duplicate-9", role: "DONOR", reportedBy: "Red Life Blood Bank", reason: "DUPLICATE_ACCOUNT", detail: "Same phone number as donor d-001.", at: new Date(NOW - 22 * 3600e3).toISOString(), status: "RESOLVED" },
  { id: "u-4", user: "rude-organizer", role: "CAMP_ORGANIZER", reportedBy: "Donor — Anjali Verma", reason: "MISCONDUCT", detail: "Refused recorded donations, behaved badly at check-in.", at: new Date(NOW - 2 * 86400e3).toISOString(), status: "REVIEWING" },
];

// Reported Users — moderation queue for user-level complaints.
export default function ReportedUsers() {
  const { notify } = useToast();
  const [reports, setReports] = useState(DEMO_REPORTS);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [investigating, setInvestigating] = useState(null);
  const [note, setNote] = useState("");
  const [suspendTarget, setSuspendTarget] = useState(null);

  const filtered = useMemo(
    () =>
      reports.filter((r) => {
        const s = search.toLowerCase();
        const match =
          !s ||
          r.user.toLowerCase().includes(s) ||
          r.reason.toLowerCase().includes(s) ||
          r.reportedBy.toLowerCase().includes(s);
        return match && (!status || r.status === status);
      }),
    [reports, search, status],
  );

  const { page, setPage, pageSize, total, paged } = usePagination(filtered, 5);

  const resolve = (report, outcome) => {
    setReports((prev) =>
      prev.map((r) => (r.id === report.id ? { ...r, status: outcome, resolutionNote: note } : r)),
    );
    notify(
      outcome === "RESOLVED"
        ? `Report on ${report.user} resolved.`
        : `Report on ${report.user} dismissed.`,
      "success",
    );
    setInvestigating(null);
    setNote("");
  };

  const suspend = () => {
    notify(
      `Suspension of ${suspendTarget.user} requires a backend endpoint (PATCH /api/admin/users/:id/status) — reported to the engineering team.`,
      "info",
    );
    setSuspendTarget(null);
  };

  return (
    <div className="page">
      <SectionHeader
        title="Reported Users"
        subtitle="Accounts flagged by donors, hospitals, or system heuristics."
      />

      <DemoNotice endpoint="GET /api/admin/reports/users">
        Report records are simulated until the moderation endpoints are implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Open reports" value={reports.filter((r) => r.status === "REVIEWING").length} icon="🚩" tone="danger" />
        <StatCard label="Resolved" value={reports.filter((r) => r.status !== "REVIEWING").length} icon="✅" tone="success" />
        <StatCard label="Total" value={reports.length} icon="📋" tone="primary" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <SearchBar value={search} onChange={setSearch} placeholder="Search user, reason, reporter…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={["REVIEWING", "RESOLVED"]} />
      </div>

      {paged.length === 0 ? (
        <EmptyState icon="🛡️" title="No reports" message="Nothing matches this view." />
      ) : (
        <div className="request-list">
          {paged.map((r) => (
            <Card key={r.id} className="request-card">
              <div className="request-card__head">
                <Badge tone={r.status === "REVIEWING" ? "warning" : "success"}>{r.status}</Badge>
                <Badge tone="neutral">{r.role}</Badge>
                <Badge tone="danger">{r.reason.replace(/_/g, " ")}</Badge>
                <span className="request-card__time">{formatDateTime(r.at)}</span>
              </div>
              <div className="request-card__body">
                <h3 className="request-card__title">{r.user}</h3>
                <p className="request-card__address">{r.detail}</p>
                <div className="request-card__meta">
                  <span>👤 Reported by {r.reportedBy}</span>
                </div>
              </div>
              <div className="request-card__footer">
                <Button size="sm" variant="secondary" onClick={() => { setInvestigating(r); setNote(""); }}>
                  Investigate
                </Button>
                <Button size="sm" variant="danger" onClick={() => setSuspendTarget(r)}>
                  Suspend user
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
        <KitModal
          title={`Investigate — ${investigating.user}`}
          onClose={() => setInvestigating(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setInvestigating(null)}>Close</Button>
              <Button variant="secondary" onClick={() => resolve(investigating, "RESOLVED")}>Resolve</Button>
              <Button variant="danger" onClick={() => resolve(investigating, "DISMISSED")}>Dismiss</Button>
            </>
          }
        >
          <div className="detail-grid">
            <div className="detail-row"><span className="detail-row__label">User</span><span className="detail-row__value">{investigating.user}</span></div>
            <div className="detail-row"><span className="detail-row__label">Role</span><span className="detail-row__value">{investigating.role}</span></div>
            <div className="detail-row"><span className="detail-row__label">Reason</span><span className="detail-row__value">{investigating.reason.replace(/_/g, " ")}</span></div>
            <div className="detail-row"><span className="detail-row__label">Reported by</span><span className="detail-row__value">{investigating.reportedBy}</span></div>
          </div>
          <p className="request-card__address" style={{ margin: "10px 0 14px" }}>{investigating.detail}</p>
          <Field label="Moderator note">
            <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Findings and action taken" />
          </Field>
        </KitModal>
      )}

      {suspendTarget && (
        <ConfirmDialog
          title={`Suspend ${suspendTarget.user}?`}
          message="Suspension is a serious action. The backend does not expose a suspension endpoint yet, so this will be reported instead of executed."
          confirmLabel="Understood"
          onConfirm={suspend}
          onCancel={() => setSuspendTarget(null)}
        />
      )}
    </div>
  );
}
