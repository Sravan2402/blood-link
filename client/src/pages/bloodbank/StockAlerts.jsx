import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Button,
  Card,
  DemoNotice,
  EmptyState,
  Field,
  Modal,
  SectionHeader,
  StatCard,
  Badge,
} from "../../components/ui";
import { bloodBanks } from "../../lib/mockData";
import { BLOOD_GROUPS, bloodGroupColor } from "../../lib/constants";

// Stock health thresholds (units per blood group).
const CRITICAL = 50;
const LOW = 100;

export default function StockAlerts() {
  const { notify } = useToast();
  const [inventory, setInventory] = useState({ ...bloodBanks[0].groups });
  const [orderOpen, setOrderOpen] = useState(null);
  const [orderForm, setOrderForm] = useState({ units: 10, note: "" });

  const rows = useMemo(
    () =>
      BLOOD_GROUPS.map((g) => ({
        group: g,
        units: inventory[g] || 0,
        level:
          (inventory[g] || 0) <= CRITICAL
            ? "critical"
            : (inventory[g] || 0) <= LOW
              ? "low"
              : "healthy",
      })),
    [inventory],
  );

  const alerts = rows.filter((r) => r.level !== "healthy");
  const criticalCount = rows.filter((r) => r.level === "critical").length;
  const lowCount = rows.filter((r) => r.level === "low").length;

  const placeOrder = () => {
    const units = Number(orderForm.units);
    if (!units || units < 1) {
      notify("Enter a valid number of units.", "error");
      return;
    }
    // Restocking is recorded locally — endpoint not implemented yet.
    setInventory((prev) => ({ ...prev, [orderOpen.group]: (prev[orderOpen.group] || 0) + units }));
    setOrderOpen(null);
    setOrderForm({ units: 10, note: "" });
    notify(`Restock order placed for ${units} units.`, "success");
  };

  return (
    <div className="page">
      <SectionHeader
        title="Low Stock Alerts"
        subtitle="Blood groups at or below safe thresholds, with one-tap restock."
        action={<Button onClick={() => navigate("/app/blood-collection")}>Record collection</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/inventory/alerts">
        Inventory is locally managed until the blood bank endpoints are implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Critical groups" value={criticalCount} icon="🚨" tone="danger" />
        <StatCard label="Low groups" value={lowCount} icon="⚠️" tone="warning" />
        <StatCard label="Healthy groups" value={rows.length - alerts.length} icon="✅" tone="success" />
      </div>

      {alerts.length === 0 ? (
        <EmptyState
          icon="✅"
          title="All stocks healthy"
          message="Every blood group is above its safety threshold."
        />
      ) : (
        <div className="alert-list">
          {alerts.map((r) => (
            <Card key={r.group} className={`alert-row alert-row--${r.level}`}>
              <div className="alert-row__info">
                <span
                  className="blood-pill"
                  style={{ background: `${bloodGroupColor(r.group)}1a`, color: bloodGroupColor(r.group) }}
                >
                  🩸 {r.group}
                </span>
                <div>
                  <strong>{r.units} units in stock</strong>
                  <span className="muted-note">
                    {r.level === "critical"
                      ? `Critical — at or below ${CRITICAL} units. Immediate collection or transfer needed.`
                      : `Low — below ${LOW} units. Schedule a collection drive.`}
                  </span>
                </div>
              </div>
              <div className="row-actions">
                <Badge tone={r.level === "critical" ? "danger" : "warning"}>
                  {r.level === "critical" ? "CRITICAL" : "LOW"}
                </Badge>
                <Button size="sm" variant="secondary" onClick={() => navigate("/app/inventory")}>
                  Manage stock
                </Button>
                <Button size="sm" onClick={() => setOrderOpen({ group: r.group })}>
                  Request units
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <h3 className="card-title">All groups</h3>
        <div className="inventory-grid">
          {rows.map((r) => (
            <div key={r.group} className={`inventory-cell ${r.level !== "healthy" ? "inventory-cell--low" : ""}`}>
              <span className="inventory-cell__group" style={{ color: bloodGroupColor(r.group) }}>
                {r.group}
              </span>
              <span className="inventory-cell__units">{r.units}</span>
              <span className="muted-note">{r.level === "healthy" ? "Healthy" : r.level}</span>
            </div>
          ))}
        </div>
      </Card>

      {orderOpen && (
        <Modal
          title={`Request ${orderOpen.group} units`}
          onClose={() => setOrderOpen(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOrderOpen(null)}>Cancel</Button>
              <Button onClick={placeOrder}>Place order</Button>
            </>
          }
        >
          <Field label="Units needed" hint="You will be notified when partner banks confirm.">
            <input
              className="input"
              type="number"
              min="1"
              value={orderForm.units}
              onChange={(e) => setOrderForm({ ...orderForm, units: e.target.value })}
            />
          </Field>
          <Field label="Note (optional)">
            <input
              className="input"
              placeholder="e.g. Elective surgeries this week"
              value={orderForm.note}
              onChange={(e) => setOrderForm({ ...orderForm, note: e.target.value })}
            />
          </Field>
        </Modal>
      )}
    </div>
  );
}
