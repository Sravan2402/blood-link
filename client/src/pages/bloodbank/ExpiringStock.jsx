import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  SectionHeader,
  StatCard,
  Badge,
} from "../../components/ui";
import { ConfirmDialog, Table, FilterSelect } from "../../components/kit";
import { bloodGroupColor, formatDate } from "../../lib/constants";
import { DEMO_BATCHES as DEMO_BATCHES_SHARED } from "../../lib/bloodbankData";

const DAY = 86400e3;

// Demo batch list — blood bank endpoints are not implemented yet.
const DEMO_BATCHES = DEMO_BATCHES_SHARED;
function daysLeft(expiresAt) {
  return Math.ceil((expiresAt - Date.now()) / DAY);
}

function batchStatus(b) {
  const d = daysLeft(b.expiresAt);
  if (d <= 1) return { label: "DISCARD NOW", tone: "danger" };
  if (d <= 3) return { label: "EXPIRING SOON", tone: "warning" };
  if (d <= 7) return { label: "WATCH", tone: "info" };
  return { label: "SAFE", tone: "success" };
}

export default function ExpiringStock() {
  const { notify } = useToast();
  const [batches, setBatches] = useState(DEMO_BATCHES);
  const [status, setStatus] = useState("");
  const [discardTarget, setDiscardTarget] = useState(null);
  const [issueTarget, setIssueTarget] = useState(null);

  const rows = useMemo(
    () =>
      batches
        .map((b) => ({
          ...b,
          days: daysLeft(b.expiresAt),
          ...batchStatus(b),
        }))
        .filter((b) => {
          if (!status) return true;
          if (status === "URGENT") return b.tone === "danger" || b.tone === "warning";
          if (status === "SAFE") return b.tone === "success";
          return b.label === status;
        })
        .sort((a, b) => a.days - b.days),
    [batches, status],
  );

  const expiringSoon = batches.filter((b) => daysLeft(b.expiresAt) <= 3).length;
  const thisWeek = batches.filter((b) => daysLeft(b.expiresAt) <= 7 && daysLeft(b.expiresAt) > 3).length;
  const safe = batches.filter((b) => daysLeft(b.expiresAt) > 7).length;

  const discard = () => {
    setBatches((prev) => prev.filter((b) => b.id !== discardTarget.id));
    notify(`Batch ${discardTarget.id} (${discardTarget.group}) discarded.`, "info");
    setDiscardTarget(null);
  };

  const issue = () => {
    setBatches((prev) => prev.filter((b) => b.id !== issueTarget.id));
    notify(`Batch ${issueTarget.id} (${issueTarget.group}) marked as issued — use first.`, "success");
    setIssueTarget(null);
  };

  const columns = [
    { key: "id", label: "Batch" },
    {
      key: "group",
      label: "Group",
      render: (b) => (
        <span className="blood-pill-sm" style={{ color: bloodGroupColor(b.group) }}>🩸 {b.group}</span>
      ),
    },
    { key: "component", label: "Component" },
    { key: "collected", label: "Collected", render: (b) => formatDate(b.collectedAt) },
    { key: "expires", label: "Expires", render: (b) => formatDate(b.expiresAt) },
    {
      key: "days",
      label: "Time left",
      align: "center",
      render: (b) => (
        <span className={b.days <= 1 ? "text-danger" : b.days <= 3 ? "text-warning" : ""}>
          {b.days < 1 ? "< 6 hours" : `${b.days} day${b.days === 1 ? "" : "s"}`}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (b) => <Badge tone={b.tone}>{b.label}</Badge>,
    },
    {
      key: "actions",
      label: "Actions",
      render: (b) => (
        <div className="row-actions">
          <button className="link-button" onClick={() => setIssueTarget(b)}>Issue first</button>
          <button className="link-button link-button--danger" onClick={() => setDiscardTarget(b)}>Discard</button>
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <SectionHeader
        title="Expiring Stock"
        subtitle="Use earliest-expiring units first and discard unsafe batches on time."
        action={<Button onClick={() => navigate("/app/blood-issues")}>Issue blood</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/inventory/expiring">
        Batch expiry is simulated until the blood bank endpoints are implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Discard now (≤1 day)" value={expiringSoon} icon="🚨" tone="danger" />
        <StatCard label="Expiring this week" value={thisWeek} icon="⏳" tone="warning" />
        <StatCard label="Safe (>7 days)" value={safe} icon="✅" tone="success" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <FilterSelect
          label="Show"
          value={status}
          onChange={setStatus}
          options={["URGENT", "DISCARD NOW", "EXPIRING SOON", "WATCH", "SAFE"]}
          allLabel="All batches"
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="🗂️" title="Nothing here" message="No batches match this filter." />
      ) : (
        <Card className="table-card">
          <div className="table-wrap">
            <Table columns={columns} rows={rows} rowKey={(b) => b.id} emptyMessage="No batches." />
          </div>
        </Card>
      )}

      {discardTarget && (
        <ConfirmDialog
          title="Discard this batch?"
          message={`Batch ${discardTarget.id} (${discardTarget.group}, ${discardTarget.component}) will be permanently removed from inventory.`}
          confirmLabel="Yes, discard"
          onConfirm={discard}
          onCancel={() => setDiscardTarget(null)}
        />
      )}

      {issueTarget && (
        <ConfirmDialog
          title="Issue this batch first?"
          message={`Batch ${issueTarget.id} (${issueTarget.group}) expires soonest — issuing it now avoids waste.`}
          confirmLabel="Yes, issue batch"
          tone="primary"
          onConfirm={issue}
          onCancel={() => setIssueTarget(null)}
        />
      )}
    </div>
  );
}
