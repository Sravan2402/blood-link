import { useState } from "react";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  SectionHeader,
  StatCard,
  ExportBar,
  Badge,
} from "../../components/ui";
import { FilterSelect } from "../../components/kit";
import { bloodGroupColor, formatDateTime } from "../../lib/constants";
import { inventoryMovements } from "../../lib/mockData";

// Inventory History — complete audit trail of every stock movement.
export default function InventoryHistory() {
  const [type, setType] = useState("");

  const movements = [...inventoryMovements].sort(
    (a, b) => new Date(b.at) - new Date(a.at),
  );

  const filtered = movements.filter((m) => !type || m.type === type);

  const rows = filtered.map((m) => ({
    time: formatDateTime(m.at),
    type: m.type.toUpperCase(),
    group: m.group,
    units: m.units,
    note: m.note || "",
  }));

  const columns = [
    { key: "time", label: "Time" },
    { key: "type", label: "Movement" },
    { key: "group", label: "Group" },
    { key: "units", label: "Units" },
    { key: "note", label: "Note" },
  ];

  const totals = {
    collected: movements.filter((m) => m.type === "collected").reduce((a, m) => a + m.units, 0),
    issued: movements.filter((m) => m.type === "issued").reduce((a, m) => a + m.units, 0),
    expired: movements.filter((m) => m.type === "expired").reduce((a, m) => a + m.units, 0),
  };

  return (
    <div className="page">
      <SectionHeader
        title="Inventory History"
        subtitle="Every collection, issue, and expiry — the full stock audit trail."
        action={<Button onClick={() => navigate("/app/inventory")}>Manage inventory</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/inventory/history">
        Showing the recorded movement log until the endpoint exists.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Units collected" value={totals.collected} icon="➕" tone="success" />
        <StatCard label="Units issued" value={totals.issued} icon="📤" tone="info" />
        <StatCard label="Units expired" value={totals.expired} icon="🗑️" tone="danger" />
      </div>

      <div className="filter-bar filter-bar--wrap">
        <FilterSelect
          label="Movement type"
          value={type}
          onChange={setType}
          options={["collected", "issued", "expired"]}
          allLabel="All movements"
        />
        <ExportBar
          rows={rows}
          columns={columns}
          name="inventory-history"
          title="Blood Bank Inventory History"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="📜" title="No movements" message="No stock movements match this filter." />
      ) : (
        <Card className="table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th><th>Movement</th><th>Group</th><th>Units</th><th>Note</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDateTime(m.at)}</td>
                    <td>
                      <Badge
                        tone={m.type === "collected" ? "success" : m.type === "issued" ? "info" : "danger"}
                      >
                        {m.type.toUpperCase()}
                      </Badge>
                    </td>
                    <td>
                      <span className="blood-pill-sm" style={{ color: bloodGroupColor(m.group) }}>
                        🩸 {m.group}
                      </span>
                    </td>
                    <td>{m.units}</td>
                    <td className="muted-note">{m.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
