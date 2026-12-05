import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Spinner,
  StatCard,
  StatusBadge,
  UrgencyBadge,
  StepTracker,
} from "../../components/ui";
import { ConfirmDialog, FilterSelect, SearchBar } from "../../components/kit";
import { formatDateTime, bloodGroupColor, REQUEST_STATUSES } from "../../lib/constants";

const TRACK_STEPS = ["Requested", "Donor selected", "Donation completed", "Closed"];

// Map a backend request row to a step index for the tracker.
function stepFor(status) {
  switch (status) {
    case "OPEN": return 0;
    case "ACCEPTED": return 1;
    case "MATCHED": return 1;
    case "COMPLETED": return 3;
    case "CANCELLED": return 3;
    default: return 0;
  }
}

const DEMO_REQUESTS = [
  { request_id: "t-1", blood_group: "O+", patient_name: "Ramesh Kumar", units_required: 2, urgency: "CRITICAL", status: "MATCHED", created_at: new Date(Date.now() - 5 * 3600e3).toISOString(), required_before: new Date(Date.now() + 6 * 3600e3).toISOString(), hospital_name: "City Care Hospital" },
  { request_id: "t-2", blood_group: "A+", patient_name: "Lakshmi Devi", units_required: 1, urgency: "HIGH", status: "OPEN", created_at: new Date(Date.now() - 26 * 3600e3).toISOString(), required_before: new Date(Date.now() + 20 * 3600e3).toISOString(), hospital_name: "City Care Hospital" },
  { request_id: "t-3", blood_group: "B+", patient_name: "Suresh Babu", units_required: 3, urgency: "MEDIUM", status: "COMPLETED", created_at: new Date(Date.now() - 3 * 86400e3).toISOString(), required_before: new Date(Date.now() - 86400e3).toISOString(), hospital_name: "City Care Hospital" },
  { request_id: "t-4", blood_group: "AB-", patient_name: "Ayesha Khan", units_required: 1, urgency: "LOW", status: "CANCELLED", created_at: new Date(Date.now() - 6 * 86400e3).toISOString(), required_before: new Date(Date.now() - 4 * 86400e3).toISOString(), hospital_name: "City Care Hospital" },
];

export default function RequestTracking() {
  const { isDemo } = useAuth();
  const { notify } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setRequests(DEMO_REQUESTS);
      } else {
        const res = await api.get("/blood-requests/my");
        setRequests(res.data.requests || []);
      }
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, [isDemo]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      total: requests.length,
      open: requests.filter((r) => r.status === "OPEN").length,
      active: requests.filter((r) => ["ACCEPTED", "MATCHED"].includes(r.status)).length,
      closed: requests.filter((r) => ["COMPLETED", "CANCELLED"].includes(r.status)).length,
    }),
    [requests],
  );

  const filtered = useMemo(
    () =>
      requests.filter((r) => {
        const q = search.toLowerCase();
        const matches =
          !q ||
          (r.patient_name || "").toLowerCase().includes(q) ||
          (r.blood_group || "").toLowerCase().includes(q) ||
          String(r.request_id).includes(q);
        return matches && (!status || r.status === status);
      }),
    [requests, search, status],
  );

  const cancelRequest = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      if (!isDemo) {
        await api.patch(`/blood-requests/${cancelTarget.request_id}/cancel`);
      }
      setRequests((prev) =>
        prev.map((r) =>
          r.request_id === cancelTarget.request_id ? { ...r, status: "CANCELLED" } : r,
        ),
      );
      notify("Request cancelled. Matching donors were notified.", "success");
      setCancelTarget(null);
    } catch (err) {
      notify(err.response?.data?.message || "Could not cancel the request.", "error");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Request Tracking"
        subtitle="Follow every blood request from creation to completion."
        action={<Button onClick={() => navigate("/app/create-request")}>+ New request</Button>}
      />

      <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

      <div className="stat-grid--4">
        <StatCard label="Total requests" value={counts.total} icon="📋" tone="primary" />
        <StatCard label="Open" value={counts.open} icon="🩸" tone="danger" />
        <StatCard label="In progress" value={counts.active} icon="⏳" tone="warning" />
        <StatCard label="Closed" value={counts.closed} icon="✅" tone="success" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search patient, blood group, or request id…"
        />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={REQUEST_STATUSES} />
      </div>

      {loading ? (
        <Spinner label="Loading request tracking…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="📡"
          title="No tracked requests"
          message={requests.length ? "No requests match your filters." : "Create a blood request to start tracking it here."}
          action={<Button onClick={() => navigate("/app/create-request")}>Create request</Button>}
        />
      ) : (
        <div className="tracking-list">
          {filtered.map((r) => {
            const cancelled = r.status === "CANCELLED";
            return (
              <Card key={r.request_id} className="tracking-card">
                <div className="tracking-card__head">
                  <div className="tracking-card__title">
                    <span
                      className="blood-pill"
                      style={{ background: `${bloodGroupColor(r.blood_group)}1a`, color: bloodGroupColor(r.blood_group) }}
                    >
                      🩸 {r.blood_group}
                    </span>
                    <div>
                      <strong>{r.patient_name || "Patient"}</strong>
                      <span className="tracking-card__sub">
                        Request #{r.request_id} · {r.units_required} unit(s) · needed by{" "}
                        {formatDateTime(r.required_before)}
                      </span>
                    </div>
                  </div>
                  <div className="tracking-card__badges">
                    <UrgencyBadge urgency={r.urgency} />
                    <StatusBadge status={r.status} />
                  </div>
                </div>

                <StepTracker
                  steps={TRACK_STEPS}
                  current={cancelled ? 3 : stepFor(r.status)}
                />

                <div className="tracking-card__footer">
                  <span className="muted-note">Created {formatDateTime(r.created_at)}</span>
                  <div className="row-actions">
                    {r.status === "OPEN" && !cancelled && (
                      <Button size="sm" variant="secondary" onClick={() => setCancelTarget(r)}>
                        Cancel
                      </Button>
                    )}
                    {["ACCEPTED", "MATCHED"].includes(r.status) && (
                      <Button size="sm" onClick={() => navigate(`/app/live-tracking?request=${r.request_id}`)}>
                        📡 Live map
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => navigate(`/app/requests/${r.request_id}`)}>
                      Donor responses
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => navigate(`/app/requests/${r.request_id}`)}>
                      View details
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {cancelTarget && (
        <ConfirmDialog
          title="Cancel this request?"
          message={`Request #${cancelTarget.request_id} for ${cancelTarget.units_required} unit(s) of ${cancelTarget.blood_group} will be cancelled and matching donors will be notified.`}
          confirmLabel={cancelling ? "Cancelling…" : "Yes, cancel request"}
          onConfirm={cancelRequest}
          onCancel={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}
