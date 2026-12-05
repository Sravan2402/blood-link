import { useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import {
  Alert,
  Button,
  Card,
  Field,
  SectionHeader,
  StatCard,
  Badge,
} from "../../components/ui";
import LiveMap from "../../components/LiveMap";
import { donors as nearbyDonors } from "../../lib/mockData";
import { DEFAULT_DONOR_START } from "../../lib/geo";
import { formatDistance, bloodGroupColor } from "../../lib/constants";

export default function MapLocation() {
  const { isDemo, user } = useAuth();
  const { notify } = useToast();
  const [coords, setCoords] = useState({ lat: "", lng: "" });
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [lastSaved, setLastSaved] = useState(null);

  const saveLocation = async (latitude, longitude) => {
    setBusy(true);
    setError("");
    try {
      if (isDemo) {
        await new Promise((r) => setTimeout(r, 400));
        setLastSaved({ latitude, longitude });
        notify("Location saved (demo session).", "success");
        return;
      }
      const res = await api.patch("/dashboard/donor/location", { latitude, longitude });
      setLastSaved(res.data.data || { latitude, longitude });
      notify("Location updated — nearby matching now uses this position.", "success");
    } catch (err) {
      setError(err.response?.data?.message || "Could not update location.");
    } finally {
      setBusy(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setCoords({
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
        });
        saveLocation(position.coords.latitude, position.coords.longitude);
      },
      () => {
        setLocating(false);
        setError("Could not access your location. Check browser permissions.");
      },
    );
  };

  const submitManual = (e) => {
    e.preventDefault();
    const lat = Number(coords.lat);
    const lng = Number(coords.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError("Enter valid coordinates (lat −90…90, lng −180…180).");
      return;
    }
    saveLocation(lat, lng);
  };

  const markers = useMemo(
    () =>
      nearbyDonors.map((d) => ({
        id: d.id,
        lat: 17.38 + (d.distanceKm / 60) * (d.id.charCodeAt(4) % 5),
        lng: 78.48 + (d.distanceKm / 60) * (d.id.charCodeAt(5) % 7),
        label: `${d.bloodGroup} · ${formatDistance(d.distanceKm)}`,
        sub: d.name,
        type: "donor",
      })),
    [],
  );

  const mapCenter = lastSaved
    ? { lat: lastSaved.latitude, lng: lastSaved.longitude, label: "You" }
    : { ...DEFAULT_DONOR_START, label: "You (approx.)" };

  return (
    <div className="page">
      <SectionHeader
        title="Map & Location"
        subtitle="Set your location so hospitals can match you with nearby requests."
      />

      <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

      <div className="dash-row">
        <Card className="map-card">
          <div className="map-card__head">
            <h3 className="card-title">Nearby donors</h3>
            <Badge tone="success">{nearbyDonors.length} donors in range</Badge>
          </div>
          <LiveMap
            height={400}
            mode="markers"
            center={mapCenter}
            markers={markers}
            eta={{ text: `${nearbyDonors.length} donors nearby`, live: true }}
          />
          <p className="muted-note">
            Approximate positions of {user?.blood_group ? `${user.blood_group} ` : ""}donors
            within your district. Your live position is never tracked — only the location you
            save here is used.
          </p>
        </Card>

        <Card className="map-side">
          <h3 className="card-title">Your location</h3>
          <div className="stat-grid--2">
            <StatCard label="Latitude" value={lastSaved ? lastSaved.latitude.toFixed(4) : "—"} icon="📍" tone="primary" />
            <StatCard label="Longitude" value={lastSaved ? lastSaved.longitude.toFixed(4) : "—"} icon="🧭" tone="info" />
          </div>

          <Button
            onClick={useCurrentLocation}
            disabled={locating || busy}
            className="map-side__cta"
          >
            {locating ? "Locating…" : "📍 Use my current location"}
          </Button>

          <div className="divider"><span>or enter manually</span></div>

          <form className="form-grid" onSubmit={submitManual}>
            <Field label="Latitude">
              <input
                className="input"
                inputMode="decimal"
                placeholder="17.385044"
                value={coords.lat}
                onChange={(e) => setCoords({ ...coords, lat: e.target.value })}
              />
            </Field>
            <Field label="Longitude">
              <input
                className="input"
                inputMode="decimal"
                placeholder="78.486671"
                value={coords.lng}
                onChange={(e) => setCoords({ ...coords, lng: e.target.value })}
              />
            </Field>
            <Button type="submit" variant="secondary" disabled={busy}>
              {busy ? "Saving…" : "Save location"}
            </Button>
          </form>
        </Card>
      </div>

      <Card>
        <h3 className="card-title">Donors near you</h3>
        <div className="mini-donor-list">
          {nearbyDonors.map((d) => (
            <div key={d.id} className="mini-donor-row">
              <div className="mini-donor-row__info">
                <strong>{d.name}</strong>
                <span>
                  <b style={{ color: bloodGroupColor(d.bloodGroup) }}>{d.bloodGroup}</b> · {d.city} ·{" "}
                  {formatDistance(d.distanceKm)} away
                </span>
              </div>
              <Badge tone={d.available ? "success" : "neutral"}>
                {d.available ? "Available" : "Unavailable"}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
