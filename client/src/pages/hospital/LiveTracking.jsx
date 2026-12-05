import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import {
  Badge,
  Button,
  Card,
  DemoNotice,
  EmptyState,
  SectionHeader,
  Spinner,
  StatCard,
  StatusBadge,
  UrgencyBadge,
} from "../../components/ui";
import { Avatar } from "../../components/kit";
import LiveMap from "../../components/LiveMap";
import {
  DEFAULT_DONOR_START,
  DEFAULT_HOSPITAL,
  ROUTE_DISTANCE_KM,
  etaMinutes,
  formatDistance,
} from "../../lib/geo";
import { bloodGroupColor, formatDateTime } from "../../lib/constants";

const POLL_MS = 1600;

// Demo journeys (donor driving to the hospital after being selected).
const DEMO_TRACKED = [
  {
    request_id: "t-1",
    blood_group: "O+",
    patient_name: "Ramesh Kumar",
    units_required: 2,
    urgency: "CRITICAL",
    status: "MATCHED",
    donor: { name: "Ravi Kumar", group: "O+", phone: "+91 99991 00001", distanceKm: ROUTE_DISTANCE_KM },
    from: { lat: 17.3955, lng: 78.4860, label: "Ravi Kumar" },
    acceptedAt: new Date(Date.now() - 26 * 60000).toISOString(),
    startedAt: new Date(Date.now() - 18 * 60000).toISOString(),
  },
  {
    request_id: "t-2",
    blood_group: "A+",
    patient_name: "Lakshmi Devi",
    units_required: 1,
    urgency: "HIGH",
    status: "ACCEPTED",
    donor: { name: "Priya Sharma", group: "A+", phone: "+91 99991 00002", distanceKm: 4.1 },
    from: { lat: 17.4420, lng: 78.3820, label: "Priya Sharma" },
    acceptedAt: new Date(Date.now() - 9 * 60000).toISOString(),
    startedAt: null,
  },
];

// Live Donation Tracking — hospital watches the selected donor travel in.
// Polls GET /api/blood-requests/:id/tracking (endpoint pending — demo simulates).
export default function LiveTracking() {
  const { isDemo } = useAuth();
  const { notify } = useToast();
  const route = useRoute();
  const [requests, setRequests] = useState(null);
  const [selectedId, setSelectedId] = useState(route.query.get("request") || "");
  const [progress, setProgress] = useState(0.12);
  const [live, setLive] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const arrivedRef = useRef(false);

  const load = useCallback(async () => {
    try {
      if (isDemo) {
        setRequests(DEMO_TRACKED);
      } else {
        const res = await api.get("/blood-requests/my");
        const mine = (res.data.requests || []).filter(
          (r) => r.status === "MATCHED" || r.status === "ACCEPTED",
        );
        setRequests(mine.map((r) => ({ ...r, donor: null, from: DEFAULT_DONOR_START })));
      }
    } catch {
      setRequests([]);
    }
  }, [isDemo]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = useMemo(() => {
    if (!requests?.length) return null;
    return requests.find((r) => String(r.request_id) === selectedId) || requests[0];
  }, [requests, selectedId]);

  // Simulated / polled journey progress.
  useEffect(() => {
    if (!live || !selected) return undefined;
    const timer = setInterval(() => {
      setProgress((p) => {
        if (p >= 1) return 1;
        const next = Math.min(1, p + 0.028);
        setLastUpdate(Date.now());
        if (next >= 1 && !arrivedRef.current) {
          arrivedRef.current = true;
          notify("Donor has arrived at the hospital. 🎉", "success");
        }
        return next;
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [live, selected, notify]);

  // Reset journey state when switching requests.
  useEffect(() => {
    arrivedRef.current = false;
    setProgress(0.12);
    setLastUpdate(Date.now());
  }, [selected?.request_id]);

  if (requests === null) return <Spinner label="Loading live tracking…" />;

  if (requests.length === 0) {
    return (
      <div className="page">
        <SectionHeader title="Live Tracking" subtitle="Watch selected donors travel to your hospital in real time." />
        <EmptyState
          icon="📡"
          title="No donors en route"
          message="Live tracking activates when you select a donor and they start sharing their location."
          action={<Button onClick={() => navigate("/app/donor-responses")}>Review donor responses</Button>}
        />
      </div>
    );
  }

  const remainingKm = selected.donor ? selected.donor.distanceKm * (1 - progress) : ROUTE_DISTANCE_KM * (1 - progress);
  const minutes = etaMinutes(remainingKm);
  const arrived = progress >= 1;

  return (
    <div className="page">
      <SectionHeader
        title="Live Tracking"
        subtitle="Real-time donor location on the way to your hospital."
        action={
          <div className="section-header__actions">
            <Button variant="secondary" onClick={() => setLive((v) => !v)}>
              {live ? "⏸ Pause updates" : "▶ Resume updates"}
            </Button>
            <Button variant="secondary" onClick={() => navigate("/app/request-tracking")}>
              ← Request tracking
            </Button>
          </div>
        }
      />

      <DemoNotice endpoint="GET /api/blood-requests/:requestId/tracking">
        Live position polling is simulated until the tracking endpoint exists.
      </DemoNotice>

      {/* Journey selector */}
      {requests.length > 1 && (
        <div className="filter-bar filter-bar--wrap">
          <label className="filter-select">
            <span className="filter-select__label">Tracking journey</span>
            <select
              className="input filter-select__input"
              value={String(selected.request_id)}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {requests.map((r) => (
                <option key={r.request_id} value={String(r.request_id)}>
                  #{r.request_id} · {r.blood_group} · {r.donor?.name || "Donor"} ({r.status})
                </option>
              ))}
            </select>
          </label>
          <Badge tone={arrived ? "success" : live ? "info" : "neutral"}>
            {arrived ? "ARRIVED" : live ? "LIVE" : "PAUSED"}
          </Badge>
        </div>
      )}

      <div className="stat-grid--4">
        <StatCard
          label="Distance remaining"
          value={arrived ? "0.0 km" : formatDistance(remainingKm)}
          icon="📍"
          tone={arrived ? "success" : "primary"}
        />
        <StatCard label="ETA" value={arrived ? "Arrived" : `~${minutes} min`} icon="⏱️" tone="info" />
        <StatCard label="Journey progress" value={`${Math.round(progress * 100)}%`} icon="🛣️" tone="warning" />
        <StatCard
          label="Last location update"
          value={lastUpdate ? formatDateTime(new Date(lastUpdate).toISOString()) : "—"}
          icon="🛰️"
          tone="neutral"
        />
      </div>

      <div className="dash-row">
        <Card className="live-map-card">
          <LiveMap
            height={460}
            route={{
              from: selected.from || DEFAULT_DONOR_START,
              to: { ...DEFAULT_HOSPITAL, label: "Your hospital" },
              progress,
            }}
            eta={{
              distanceKm: remainingKm,
              minutes,
              live: live && !arrived,
              text: arrived ? "Donor arrived" : undefined,
            }}
          />
        </Card>

        <Card className="live-donor-card">
          <div className="profile-summary">
            <Avatar name={selected.donor?.name || "Donor"} size={54} />
            <div>
              <h3>{selected.donor?.name || "Selected donor"}</h3>
              <span
                className="blood-pill-sm"
                style={{ color: bloodGroupColor(selected.donor?.group || selected.blood_group) }}
              >
                🩸 {selected.donor?.group || selected.blood_group}
              </span>
              {selected.donor && <span className="muted-note">{selected.donor.phone}</span>}
            </div>
          </div>

          <div className="detail-grid" style={{ margin: "14px 0" }}>
            <div className="detail-row"><span className="detail-row__label">Request</span><span className="detail-row__value">#{selected.request_id} · {selected.units_required} unit(s)</span></div>
            <div className="detail-row"><span className="detail-row__label">Patient</span><span className="detail-row__value">{selected.patient_name || "—"}</span></div>
            <div className="detail-row"><span className="detail-row__label">Urgency</span><span className="detail-row__value"><UrgencyBadge urgency={selected.urgency} /></span></div>
            <div className="detail-row"><span className="detail-row__label">Status</span><span className="detail-row__value"><StatusBadge status={selected.status} /></span></div>
          </div>

          <div className="row-actions" style={{ marginBottom: 14 }}>
            {selected.donor?.phone && (
              <Button size="sm" onClick={() => { window.location.href = `tel:${selected.donor.phone}`; }}>
                📞 Call donor
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => notify("Donor will receive your message via notifications.", "success")}>
              💬 Message
            </Button>
          </div>

          <h3 className="card-title">Journey timeline</h3>
          <div className="tracking-events">
            <div className="tracking-event tracking-event--done">
              <span className="tracking-event__dot" />
              <div>
                <strong>Donor accepted request</strong>
                <small>{formatDateTime(selected.acceptedAt || new Date().toISOString())}</small>
              </div>
            </div>
            <div className={`tracking-event ${progress > 0.1 ? "tracking-event--done" : ""}`}>
              <span className="tracking-event__dot" />
              <div>
                <strong>Started journey — live location sharing ON</strong>
                <small>{selected.startedAt ? formatDateTime(selected.startedAt) : "Pending donor start"}</small>
              </div>
            </div>
            <div className={`tracking-event ${progress > 0.5 ? "tracking-event--done" : ""}`}>
              <span className="tracking-event__dot" />
              <div>
                <strong>Halfway — approaching your area</strong>
                <small>{progress > 0.5 ? "Position updating live" : "Waiting"}</small>
              </div>
            </div>
            <div className={`tracking-event ${arrived ? "tracking-event--done" : ""}`}>
              <span className="tracking-event__dot" />
              <div>
                <strong>Arrived at hospital</strong>
                <small>{arrived ? "Donation can proceed" : `~${minutes} min remaining`}</small>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
