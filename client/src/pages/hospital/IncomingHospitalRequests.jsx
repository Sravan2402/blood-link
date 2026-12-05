import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  StatCard,
  UrgencyBadge,
} from "../../components/ui";
import { ConfirmDialog } from "../../components/kit";
import { bloodGroupColor, formatDateTime } from "../../lib/constants";

const NOW = Date.now();

const DEMO_INCOMING = [
  { id: "hr-1", from: "Sunshine Multispeciality", group: "O+", component: "Whole Blood", units: 2, urgency: "CRITICAL", note: "ER trauma case — need tonight.", at: new Date(NOW - 30 * 60000).toISOString(), status: "PENDING" },
  { id: "hr-2", from: "Regional Trauma Centre", group: "A-", component: "Packed Cells", units: 1, urgency: "HIGH", note: "Scheduled surgery tomorrow 8 AM.", at: new Date(NOW - 4 * 3600e3).toISOString(), status: "PENDING" },
  { id: "hr-3", from: "Hope Children's Hospital", group: "B+", component: "Platelets", units: 1, urgency: "MEDIUM", note: "Pediatric transfusion this week.", at: new Date(NOW - 26 * 3600e3).toISOString(), status: "ACCEPTED" },
  { id: "hr-4", from: "Apollo Heart Institute", group: "AB+", component: "Plasma", units: 2, urgency: "LOW", note: "Stock top-up for next month.", at: new Date(NOW - 2 * 86400e3).toISOString(), status: "REJECTED" },
];

// Incoming Hospital Requests — accept/reject peer hospital blood requests.
export default function IncomingHospitalRequests() {
  const { notify } = useToast();
  const [requests, setRequests] = useState(DEMO_INCOMING);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const pending = requests.filter((r) => r.status === "PENDING");
  const units = useMemo(() => pending.reduce((a, r) => a + r.units, 0), [pending]);

  const respond = (target, status) => {
    setRequests((prev) => prev.map((r) => (r.id === target.id ? { ...r, status } : r)));
    notify(
      status === "ACCEPTED"
        ? `Accepted — ${target.units} unit(s) of ${target.group} reserved for ${target.from}.`
        : `Declined the request from ${target.from}.`,
      status === "ACCEPTED" ? "success" : "info",
    );
    setConfirmTarget(null);
  };

  return (
    <div className="page">
      <SectionHeader
        title="Incoming Hospital Requests"
        subtitle="Blood requests from other hospitals — accept to reserve units or decline."
        action={<Button onClick={() => navigate("/app/send-hospital-request")}>Send a request →</Button>}
      />

      <Alert tone="info">
        Peer-to-peer requests are coordinated through the hospital network channel
        until the dedicated endpoint ships.
      </Alert>

      <div className="stat-grid--3">
        <StatCard label="Pending" value={pending.length} icon="📨" tone="warning" />
        <StatCard label="Units requested" value={units} icon="🩸" tone="primary" />
        <StatCard label="Handled" value={requests.length - pending.length} icon="✅" tone="success" />
      </div>

      {requests.length === 0 ? (
        <EmptyState icon="📭" title="No incoming requests" message="Requests from partner hospitals will appear here." />
      ) : (
        <div className="request-list">
          {requests.map((r) => (
            <Card key={r.id} className="request-card">
              <div className="request-card__head">
                <span
                  className="blood-pill"
                  style={{ background: `${bloodGroupColor(r.group)}1a`, color: bloodGroupColor(r.group) }}
                >
                  🩸 {r.group} · {r.units}u
                </span>
                <UrgencyBadge urgency={r.urgency} />
                <Badge tone={r.status === "PENDING" ? "warning" : r.status === "ACCEPTED" ? "success" : "danger"}>
                  {r.status}
                </Badge>
              </div>
              <div className="request-card__body">
                <h3 className="request-card__title">{r.from}</h3>
                <p className="request-card__address">{r.note}</p>
                <div className="request-card__meta">
                  <span>🧪 {r.component}</span>
                  <span>🕒 {formatDateTime(r.at)}</span>
                </div>
              </div>
              <div className="request-card__footer">
                {r.status === "PENDING" ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmTarget({ ...r, next: "REJECTED" })}>
                      Decline
                    </Button>
                    <Button size="sm" onClick={() => setConfirmTarget({ ...r, next: "ACCEPTED" })}>
                      Accept & reserve
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => navigate("/app/blood-transfers")}>
                    View transfers
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {confirmTarget && (
        <ConfirmDialog
          title={confirmTarget.next === "ACCEPTED" ? "Accept this request?" : "Decline this request?"}
          message={
            confirmTarget.next === "ACCEPTED"
              ? `${confirmTarget.units} unit(s) of ${confirmTarget.group} will be reserved for ${confirmTarget.from}. You can dispatch it from Blood Transfers.`
              : `The request from ${confirmTarget.from} will be declined and they will be notified.`
          }
          confirmLabel={confirmTarget.next === "ACCEPTED" ? "Yes, accept" : "Yes, decline"}
          tone={confirmTarget.next === "ACCEPTED" ? "primary" : "danger"}
          onConfirm={() => respond(confirmTarget, confirmTarget.next)}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  );
}
