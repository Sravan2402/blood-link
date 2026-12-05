import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import {
  Alert,
  Badge,
  Button,
  Card,
  DemoNotice,
  EmptyState,
  SectionHeader,
  Spinner,
  StatCard,
  ToggleRow,
  UrgencyBadge,
} from "../../components/ui";
import { ConfirmDialog } from "../../components/kit";
import LiveMap from "../../components/LiveMap";
import {
  DEFAULT_HOSPITAL,
  ROUTE_DISTANCE_KM,
  etaMinutes,
  formatDistance,
} from "../../lib/geo";

const POLL_MS = 1600;

const DEMO_TRIP = {
  request_id: "s-1",
  blood_group: "O+",
  patient_name: "Ramesh Kumar",
  hospital_name: "City Care Hospital",
  hospital_phone: "+91 98480 11221",
  hospital_address: "Road No. 10, Banjara Hills, Hyderabad",
  urgency: "CRITICAL",
  units_required: 2,
  distanceKm: ROUTE_DISTANCE_KM,
  from: { lat: 17.3955, lng: 78.4860, label: "You" },
};

// DonateNavigate — after accepting, the donor follows a live route to the
// hospital; the hospital sees the same journey on its Live Tracking page.
export default function DonateNavigate() {
  const routeInfo = useRoute();
  const requestId = routeInfo.segments[1];
  const { isDemo } = useAuth();
  const { notify } = useToast();

  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(true);
  const [progress, setProgress] = useState(0.08);
  const [arrived, setArrived] = useState(false);
  const [arriveConfirm, setArriveConfirm] = useState(false);
  const arrivedRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setTrip(DEMO_TRIP);
      } else {
        // Matched donations are the trips in progress.
        const res = await api.get("/blood-requests/donors/my-donations");
        const rows = res.data.donations || res.data.history || [];
        const active = rows.find(
          (d) => d.status === "MATCHED" && (!requestId || String(d.request_id) === requestId),
        ) || rows.find((d) => d.status === "MATCHED");
        if (active) {
          setTrip({
            ...DEMO_TRIP,
            request_id: active.request_id,
            blood_group: active.blood_group,
            hospital_name: active.hospital_name || "The hospital",
            patient_name: active.patient_name,
          });
        } else {
          setTrip(null);
        }
      }
    } catch {
      setTrip(null);
    } finally {
      setLoading(false);
    }
  }, [isDemo, requestId]);

  useEffect(() => {
    load();
  }, [load]);

  // Simulated / polled movement toward the hospital.
  useEffect(() => {
    if (!trip || !sharing || arrived) return undefined;
    const timer = setInterval(() => {
      setProgress((p) => {
        if (p >= 1) return 1;
        const next = Math.min(1, p + 0.026);
        if (next >= 1 && !arrivedRef.current) {
          arrivedRef.current = true;
          notify("You've reached the hospital. Check in at the front desk.", "success");
        }
        return next;
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [trip, sharing, arrived, notify]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      notify("Geolocation is not supported by your browser.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => notify("Location acquired — live route updated from your position.", "success"),
      () => notify("Could not access your location. Using your saved location.", "info"),
    );
  };

  if (loading) return <Spinner label="Loading your journey…" />;

  if (!trip) {
    return (
      <div className="page">
        <SectionHeader title="Navigate to Hospital" subtitle="Turn-by-turn route and live tracking after you accept a donation." />
        <EmptyState
          icon="🧭"
          title="No active donation journey"
          message="When a hospital selects you for a donation, your route to them appears here."
          action={<Button onClick={() => navigate("/app/find-blood")}>Respond to requests</Button>}
        />
      </div>
    );
  }

  const remainingKm = trip.distanceKm * (1 - progress);
  const minutes = etaMinutes(remainingKm);
  const arrivedState = progress >= 1 || arrived;

  const steps = [
    { icon: "🧭", text: `Head northwest from your position toward MG Road`, dist: "0.6 km" },
    { icon: "↱", text: "Turn right onto Park Avenue and continue straight", dist: "2.1 km" },
    { icon: "↰", text: "At the signal, turn left onto Jubilee Road", dist: "1.8 km" },
    { icon: "➡️", text: "Continue on Jubilee Road — follow the blood-link signs", dist: "1.3 km" },
    { icon: "🏥", text: `Destination on your left — ${trip.hospital_name}`, dist: "0.6 km" },
  ];

  return (
    <div className="page">
      <SectionHeader
        title="Navigate to Hospital"
        subtitle={`Your live route to ${trip.hospital_name}. The hospital sees your position in real time.`}
        action={
          <Button variant="secondary" onClick={() => navigate("/app/selected-requests")}>
            ← My selections
          </Button>
        }
      />

      <DemoNotice endpoint="GET/POST /api/blood-requests/:requestId/tracking">
        Journey updates are simulated until the live-tracking endpoint exists.
      </DemoNotice>

      <div className="stat-grid--4">
        <StatCard
          label="Distance to hospital"
          value={arrivedState ? "0.0 km" : formatDistance(remainingKm)}
          icon="📍"
          tone={arrivedState ? "success" : "primary"}
        />
        <StatCard label="ETA" value={arrivedState ? "Arrived ✅" : `~${minutes} min`} icon="⏱️" tone="info" />
        <StatCard label="Blood group" value={trip.blood_group} icon="🩸" tone="danger" />
        <StatCard label="Journey progress" value={`${Math.round(progress * 100)}%`} icon="🛣️" tone="warning" />
      </div>

      <Card className="live-map-card">
        <div className="dash-card__head" style={{ marginBottom: 10 }}>
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            {trip.hospital_name} · {trip.hospital_address}
          </h3>
          <Badge tone={sharing ? (arrivedState ? "success" : "info") : "neutral"}>
            {arrivedState ? "ARRIVED" : sharing ? "SHARING LIVE" : "SHARING OFF"}
          </Badge>
        </div>
        <LiveMap
          height={440}
          route={{
            from: trip.from,
            to: { ...DEFAULT_HOSPITAL, label: trip.hospital_name },
            progress,
          }}
          eta={{
            distanceKm: remainingKm,
            minutes,
            live: sharing && !arrivedState,
            text: arrivedState ? "You have arrived" : undefined,
          }}
        />
        <div className="journey-controls">
          <Button size="sm" variant="secondary" onClick={useCurrentLocation}>
            📡 Refresh my position
          </Button>
          {!arrivedState && (
            <Button size="sm" onClick={() => setArriveConfirm(true)}>
              🏥 I've arrived
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => { window.location.href = `tel:${trip.hospital_phone}`; }}>
            📞 Call hospital
          </Button>
        </div>
      </Card>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Turn-by-turn directions</h3>
          <div className="nav-steps">
            {steps.map((s, i) => (
              <div
                key={i}
                className={`nav-step ${progress * steps.length > i ? "nav-step--done" : ""}`}
              >
                <span className="nav-step__icon">{s.icon}</span>
                <div className="nav-step__body">
                  <span>{s.text}</span>
                  <small>{s.dist}</small>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="card-title">Trip details</h3>
          <div className="detail-grid">
            <div className="detail-row"><span className="detail-row__label">Request</span><span className="detail-row__value">#{trip.request_id}</span></div>
            <div className="detail-row"><span className="detail-row__label">Patient</span><span className="detail-row__value">{trip.patient_name || "—"}</span></div>
            <div className="detail-row"><span className="detail-row__label">Urgency</span><span className="detail-row__value"><UrgencyBadge urgency={trip.urgency} /></span></div>
            <div className="detail-row"><span className="detail-row__label">Units</span><span className="detail-row__value">{trip.units_required}</span></div>
          </div>

          <h3 className="card-title" style={{ marginTop: 16 }}>Live location sharing</h3>
          <ToggleRow
            label="Share my live location"
            description="The hospital watches your position update on their Live Tracking page until you arrive."
            checked={sharing && !arrivedState}
            onChange={(v) => {
              setSharing(v);
              notify(
                v
                  ? "Live location ON — the hospital can now see your position."
                  : "Live location paused — the hospital sees your last known position.",
                v ? "success" : "info",
              );
            }}
          />
          <Alert tone="info">
            Your position is shared only for this donation journey and stops automatically when you mark arrival.
          </Alert>
        </Card>
      </div>

      {arriveConfirm && (
        <ConfirmDialog
          title="Confirm arrival?"
          message={`Confirm you've reached ${trip.hospital_name}. Live sharing will stop and the hospital will be notified to begin the donation.`}
          confirmLabel="Yes, I've arrived"
          tone="primary"
          onConfirm={() => {
            setProgress(1);
            setArrived(true);
            setArriveConfirm(false);
            notify("Hospital notified — please check in at the front desk. Thank you for donating! ❤️", "success");
          }}
          onCancel={() => setArriveConfirm(false)}
        />
      )}
    </div>
  );
}
