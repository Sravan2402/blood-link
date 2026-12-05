import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SectionHeader,
} from "../../components/ui";
import { FilterSelect } from "../../components/kit";
import LiveMap from "../../components/LiveMap";
import { bloodCamps } from "../../lib/mockData";
import { formatDate } from "../../lib/constants";

// Nearby Camps + Blood Camp Map — upcoming camps visualized with filters.
export default function NearbyCamps() {
  const { notify } = useToast();
  const [city, setCity] = useState("");
  const [status, setStatus] = useState("upcoming");

  const cities = useMemo(() => [...new Set(bloodCamps.map((c) => c.city))], []);

  const filtered = useMemo(
    () =>
      bloodCamps.filter((c) => {
        const matchesCity = !city || c.city === city;
        const matchesStatus = !status || c.status === status;
        return matchesCity && matchesStatus;
      }),
    [city, status],
  );

  const markers = useMemo(
    () =>
      filtered.map((c, i) => {
        const angle = (i / Math.max(1, filtered.length)) * Math.PI * 2;
        const spread = 0.05 + (i % 4) * 0.025;
        return {
          id: c.id,
          label: `${c.title.slice(0, 18)}…`,
          lat: 17.42 + Math.cos(angle) * spread,
          lng: 78.44 + Math.sin(angle) * spread,
          type: "camp",
        };
      }),
    [filtered],
  );

  return (
    <div className="page">
      <SectionHeader
        title="Nearby Camps"
        subtitle="Donation camps around you on a map — register with one tap."
        action={<Button onClick={() => navigate("/app/blood-camps")}>List view</Button>}
      />

      <div className="filter-bar filter-bar--wrap">
        <FilterSelect label="City" value={city} onChange={setCity} options={cities} />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={["upcoming", "ongoing", "completed"]}
        />
      </div>

      <Card className="map-card">
        <div className="map-card__head">
          <h3 className="card-title">Camp map</h3>
          <Badge tone="primary">{filtered.length} camp(s)</Badge>
        </div>
        {markers.length ? (
          <LiveMap
            height={380}
            center={{ lat: 17.42, lng: 78.44, label: "You" }}
            markers={markers}
            eta={{ text: `${filtered.length} camps mapped`, live: false }}
          />
        ) : (
          <EmptyState
            icon="🗺️"
            title="No camps match"
            message="Try a different city or clear the status filter."
          />
        )}
        <p className="muted-note">
          Positions are approximate. Open the camp details for the exact venue address
          and timings.
        </p>
      </Card>

      <div className="request-list">
        {filtered.map((c) => (
          <Card key={c.id} className="camp-card">
            <div className="camp-card__head">
              <span className="camp-card__poster">{c.poster}</span>
              <div>
                <strong>{c.title}</strong>
                <span className="request-card__meta">
                  <span>📅 {formatDate(c.date)} · {c.time}</span>
                  <span>📍 {c.location}, {c.city}</span>
                  <span>🩸 {c.organizer}</span>
                </span>
              </div>
              <Badge tone={c.status === "ongoing" ? "success" : c.status === "completed" ? "neutral" : "primary"}>
                {c.status?.toUpperCase()}
              </Badge>
            </div>
            <div className="camp-card__footer">
              <span className="muted-note">
                {c.registered}/{c.capacity} registered · {Math.max(0, c.capacity - c.registered)} seats left
              </span>
              <Button
                size="sm"
                disabled={c.status === "completed" || c.registered >= c.capacity}
                onClick={() => {
                  notify(`Opening registration for “${c.title}”.`, "info");
                  navigate("/app/blood-camps");
                }}
              >
                {c.registered >= c.capacity ? "Camp full" : "Register"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
