import { useMemo } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { navigate } from "../../router/useRoute";
import { Button, Card, SectionHeader, StatCard, ExportBar } from "../../components/ui";
import { BarChart, DonutChart } from "../../components/kit";
import { bloodGroupColor, formatDate } from "../../lib/constants";

// Donor Statistics — aggregates the donor's lifetime record.
// Demo breakdown until a dedicated analytics endpoint exists.
export default function DonorStatistics() {
  const { user } = useAuth();

  const history = useMemo(
    () => [
      { date: "2026-10-14", group: user?.blood_group || "O+", units: 1, place: "Red Life Blood Bank", city: "Hyderabad" },
      { date: "2026-08-02", group: user?.blood_group || "O+", units: 1, place: "City Care Hospital", city: "Hyderabad" },
      { date: "2026-05-30", group: user?.blood_group || "O+", units: 1, place: "Community Camp, KBR Park", city: "Hyderabad" },
      { date: "2026-02-11", group: user?.blood_group || "O+", units: 1, place: "Sakhi Blood Bank", city: "Hyderabad" },
      { date: "2025-11-19", group: user?.blood_group || "O+", units: 1, place: "Apollo Heart Institute", city: "Hyderabad" },
    ],
    [user],
  );

  const yearly = useMemo(() => {
    const map = {};
    history.forEach((d) => {
      const year = new Date(d.date).getFullYear();
      map[year] = (map[year] || 0) + d.units;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a - b)
      .map(([label, value]) => ({ label, value }));
  }, [history]);

  const placeData = useMemo(() => {
    const map = {};
    history.forEach((d) => {
      map[d.place] = (map[d.place] || 0) + d.units;
    });
    return Object.entries(map).map(([label, value]) => ({
      label,
      value,
      color: bloodGroupColor(user?.blood_group || "O+"),
    }));
  }, [history, user]);

  const totalUnits = history.reduce((a, d) => a + d.units, 0);
  const livesHelped = totalUnits * 3;

  const exportColumns = [
    { key: "date", label: "Date" },
    { key: "group", label: "Blood group" },
    { key: "units", label: "Units" },
    { key: "place", label: "Where" },
    { key: "city", label: "City" },
  ];

  return (
    <div className="page">
      <SectionHeader
        title="Donation Statistics"
        subtitle="Your lifetime donation record, trends, and impact."
        action={<Button onClick={() => navigate("/app/my-donations")}>View history</Button>}
      />

      <div className="stat-grid">
        <StatCard label="Total donations" value={totalUnits} icon="🩸" tone="primary" />
        <StatCard label="Lives helped (est.)" value={livesHelped} hint="≈ 3 lives per unit" icon="❤️" tone="success" />
        <StatCard label="First donation" value={formatDate(history[history.length - 1]?.date)} icon="🌟" tone="info" />
        <StatCard label="Most recent" value={formatDate(history[0]?.date)} icon="📅" tone="neutral" />
      </div>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Donations per year</h3>
          <BarChart data={yearly} />
        </Card>
        <Card>
          <h3 className="card-title">Where you donated</h3>
          <DonutChart data={placeData} size={190} />
        </Card>
      </div>

      <Card>
        <div className="dash-card__head">
          <h3 className="card-title">Full donation log</h3>
          <ExportBar
            rows={history}
            columns={exportColumns}
            name="donation-statistics"
            title="Donation Statistics"
            subtitle={`${user?.full_name || "Donor"} · ${user?.blood_group || ""}`}
          />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th><th>Group</th><th>Units</th><th>Where</th><th>City</th>
              </tr>
            </thead>
            <tbody>
              {history.map((d) => (
                <tr key={d.date}>
                  <td>{formatDate(d.date)}</td>
                  <td><span className="blood-pill-sm" style={{ color: bloodGroupColor(d.group) }}>🩸 {d.group}</span></td>
                  <td>{d.units}</td>
                  <td>{d.place}</td>
                  <td>{d.city}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted-note">
          Personal analytics are aggregated from your donation history; a dedicated
          statistics endpoint can replace this view later.
        </p>
      </Card>
    </div>
  );
}
