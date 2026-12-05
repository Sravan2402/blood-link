import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { navigate } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Spinner,
  StatusBadge,
  UrgencyBadge,
  Badge,
} from "../../components/ui";
import { bloodGroupColor, formatDate, formatDistance } from "../../lib/constants";

const DEMO_SELECTED = [
  { request_id: "s-1", blood_group: "O+", patient_name: "Ramesh Kumar", hospital: "City Care Hospital", city: "Hyderabad", units_required: 2, urgency: "CRITICAL", status: "MATCHED", completed_at: null, required_before: new Date(Date.now() + 5 * 3600e3).toISOString(), distanceKm: 1.8, selected_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { request_id: "s-2", blood_group: "O+", patient_name: "Lakshmi Devi", hospital: "Apollo Heart Institute", city: "Hyderabad", units_required: 1, urgency: "HIGH", status: "COMPLETED", completed_at: new Date(Date.now() - 6 * 86400e3).toISOString(), required_before: new Date(Date.now() - 7 * 86400e3).toISOString(), distanceKm: 4.1, selected_at: new Date(Date.now() - 8 * 86400e3).toISOString() },
];

// Selected Requests — donations where the hospital chose this donor.
export default function SelectedRequests() {
  const { isDemo } = useAuth();
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setSelected(DEMO_SELECTED);
      } else {
        // Donation history with status MATCHED = hospital selected this donor.
        const res = await api.get("/blood-requests/donors/my-donations");
        const rows = res.data.donations || res.data.history || [];
        setSelected(rows.filter((d) => d.status === "MATCHED" || d.status === "COMPLETED"));
      }
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load selected donations.");
    } finally {
      setLoading(false);
    }
  }, [isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const active = useMemo(() => selected.filter((s) => s.status !== "COMPLETED"), [selected]);
  const done = useMemo(() => selected.filter((s) => s.status === "COMPLETED"), [selected]);

  const renderCard = (s) => (
    <Card key={s.request_id} className="request-card">
      <div className="request-card__head">
        <span
          className="blood-pill"
          style={{ background: `${bloodGroupColor(s.blood_group)}1a`, color: bloodGroupColor(s.blood_group) }}
        >
          🩸 {s.blood_group}
        </span>
        <UrgencyBadge urgency={s.urgency} />
        <StatusBadge status={s.status} />
        {s.status === "MATCHED" && <Badge tone="primary">YOU WERE SELECTED</Badge>}
      </div>
      <div className="request-card__body">
        <h3 className="request-card__title">{s.patient_name || "Patient"} · {s.hospital}</h3>
        <div className="request-card__meta">
          <span>📍 {s.city}</span>
          <span>🧪 {s.units_required} unit(s)</span>
          <span>📏 {formatDistance(s.distanceKm)}</span>
          <span>🗓️ needed by {formatDate(s.required_before)}</span>
        </div>
        {s.completed_at && (
          <p className="muted-note">Donation completed on {formatDate(s.completed_at)} — thank you! ❤️</p>
        )}
      </div>
      <div className="request-card__footer">
        {s.status === "MATCHED" && (
          <Button size="sm" onClick={() => navigate(`/app/navigate/${s.request_id}`)}>
            🧭 Navigate to hospital
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => navigate(`/app/requests/${s.request_id}`)}>
          View request
        </Button>
        {s.status === "COMPLETED" && (
          <Button size="sm" variant="secondary" onClick={() => navigate(`/app/certificate?donation=dn-${s.request_id.slice(-1)}`)}>
            📜 Certificate
          </Button>
        )}
      </div>
    </Card>
  );

  return (
    <div className="page">
      <SectionHeader
        title="Selected Requests"
        subtitle="Donations where a hospital selected you as the donor."
        action={<Button variant="secondary" onClick={() => navigate("/app/my-responses")}>My responses</Button>}
      />

      <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

      {loading ? (
        <Spinner label="Loading selected donations…" />
      ) : selected.length === 0 ? (
        <EmptyState
          icon="⭐"
          title="No selections yet"
          message="When a hospital picks you for a donation, it appears here."
          action={<Button onClick={() => navigate("/app/find-blood")}>Browse open requests</Button>}
        />
      ) : (
        <>
          {active.length > 0 && (
            <>
              <h3 className="card-title">Active selections ({active.length})</h3>
              <div className="request-list">{active.map(renderCard)}</div>
            </>
          )}
          {done.length > 0 && (
            <>
              <h3 className="card-title" style={{ marginTop: 22 }}>Completed selections ({done.length})</h3>
              <div className="request-list">{done.map(renderCard)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
