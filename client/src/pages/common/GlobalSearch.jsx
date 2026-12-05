import { useMemo, useState } from "react";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
} from "../../components/ui";
import { SearchBar, FilterSelect } from "../../components/kit";
import { donors, hospitals, bloodCamps } from "../../lib/mockData";
import { formatDistance } from "../../lib/constants";
import { useAuth } from "../../contexts/AuthContext";

// Global Search — one search box across donors, hospitals, camps, and requests.
export default function GlobalSearch() {
  const { role } = useAuth();
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("");

  const requestResults = useMemo(() => {
    const s = q.toLowerCase();
    if (!s) return [];
    return [
      { id: "req-5012", title: "Request #5012 — O+ at City Care Hospital", meta: "2 units · CRITICAL · Hyderabad", path: "/app/dashboard" },
      { id: "req-4988", title: "Request #4988 — A+ at Sunshine Multispeciality", meta: "1 unit · HIGH · Secunderabad", path: "/app/dashboard" },
    ].filter((r) => r.title.toLowerCase().includes(s));
  }, [q]);

  const donorResults = useMemo(() => {
    const s = q.toLowerCase();
    if (!s || (scope && scope !== "donors")) return [];
    return donors
      .filter((d) => d.name.toLowerCase().includes(s) || d.bloodGroup.toLowerCase() === s)
      .map((d) => ({
        id: d.id,
        title: `${d.name} — ${d.bloodGroup}`,
        meta: `${d.city} · ${formatDistance(d.distanceKm)} · ${d.available ? "Available" : "Busy"}`,
        path: role === "HOSPITAL" ? "/app/find-donors" : "/app/dashboard",
      }));
  }, [q, scope, role]);

  const hospitalResults = useMemo(() => {
    const s = q.toLowerCase();
    if (!s || (scope && scope !== "hospitals")) return [];
    return hospitals
      .filter((h) => h.name.toLowerCase().includes(s) || h.city.toLowerCase().includes(s))
      .map((h) => ({
        id: h.id,
        title: h.name,
        meta: `${h.city} · ${h.address}`,
        path: role === "HOSPITAL" ? "/app/hospital-network" : "/app/dashboard",
      }));
  }, [q, scope, role]);

  const campResults = useMemo(() => {
    const s = q.toLowerCase();
    if (!s || (scope && scope !== "camps")) return [];
    return bloodCamps
      .filter((c) => c.title.toLowerCase().includes(s) || c.city.toLowerCase().includes(s))
      .map((c) => ({
        id: c.id,
        title: `${c.poster} ${c.title}`,
        meta: `${formatDate(c.date)} · ${c.city} · ${c.registered}/${c.capacity} registered`,
        path: "/app/blood-camps",
      }));
  }, [q, scope, role]);

  const results = [...requestResults, ...donorResults, ...hospitalResults, ...campResults];

  return (
    <div className="page">
      <SectionHeader
        title="Global Search"
        subtitle="Find anything across BloodLink — requests, donors, hospitals, and camps."
      />

      <div className="filter-bar filter-bar--wrap">
        <SearchBar value={q} onChange={setQ} placeholder="Type to search everything…" onSubmit={() => {}} />
        <FilterSelect
          label="Scope"
          value={scope}
          onChange={setScope}
          options={["donors", "hospitals", "camps"]}
          allLabel="Everything"
        />
      </div>

      {!q ? (
        <EmptyState
          icon="🔎"
          title="Start typing to search"
          message="Search blood requests, donors by name or blood group, hospitals, and donation camps."
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon="🫥"
          title={`No results for “${q}”`}
          message="Try a shorter query — a name, blood group, city, or hospital."
        />
      ) : (
        <div className="request-list">
          {results.map((r) => (
            <Card key={`${r.id}-${r.title}`} className="request-card">
              <div className="request-card__body">
                <h3 className="request-card__title">{r.title}</h3>
                <div className="request-card__meta"><span>{r.meta}</span></div>
              </div>
              <div className="request-card__footer">
                <Button size="sm" onClick={() => navigate(r.path)}>Open</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
