
import { useAuth } from "../../contexts/AuthContext";
import { Badge, Button, Card, SectionHeader, StatCard, StatusBadge } from "../../components/ui";
import { Avatar, DonutChart, BarChart } from "../../components/kit";
import { bloodBanks, inventoryMovements, transfers } from "../../lib/mockData";
import { BLOOD_GROUPS, bloodGroupColor, formatDateTime } from "../../lib/constants";
import { STOCK_THRESHOLDS, countExpiringSoon, countExpiringThisWeek, DEMO_INQUIRIES } from "../../lib/bloodbankData";
import { navigate } from "../../router/useRoute";

export default function BloodBankDashboard() {
  const { user } = useAuth();
  const bank = bloodBanks[0];

  const totalUnits = Object.values(bank.groups).reduce((a, b) => a + b, 0);
  const donutData = BLOOD_GROUPS.map((g) => ({
    label: g,
    value: bank.groups[g] || 0,
    color: bloodGroupColor(g),
  }));

  const collected = inventoryMovements.filter((m) => m.type === "collected").reduce((a, m) => a + m.units, 0);
  const issued = inventoryMovements.filter((m) => m.type === "issued").reduce((a, m) => a + m.units, 0);

  // Operations & alerts summary
  const criticalCount = BLOOD_GROUPS.filter((g) => (bank.groups[g] || 0) <= STOCK_THRESHOLDS.CRITICAL).length;
  const lowCount = BLOOD_GROUPS.filter(
    (g) => (bank.groups[g] || 0) > STOCK_THRESHOLDS.CRITICAL && (bank.groups[g] || 0) <= STOCK_THRESHOLDS.LOW,
  ).length;
  const expiringSoon = countExpiringSoon();
  const expiringWeek = countExpiringThisWeek();
  const pendingInquiries = DEMO_INQUIRIES.filter((q) => q.status === "PENDING");

  return (
    <div className="page">
      <SectionHeader
        title={`Welcome, ${user?.full_name || bank.name} 👋`}
        subtitle="Blood bank inventory and operations overview."
        action={<Button onClick={() => navigate("/app/inventory")}>Manage inventory</Button>}
      />

      <div className="dash-row">
        <Card className="profile-summary-card">
          <div className="profile-summary">
            <Avatar name={bank.name} size={56} />
            <div>
              <h3>{bank.name}</h3>
              <p>📍 {bank.address}</p>
              <StatusBadge status={bank.open ? "OPEN" : "CANCELLED"} />
            </div>
          </div>
          <div className="profile-completion">
            <div className="profile-completion__head">
              <span>Registration</span>
              <span>BB-2021-0042</span>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate("/app/profile")}>Edit profile</Button>
          </div>
        </Card>

        <Card className="inventory-summary">
          <h3>Stock summary</h3>
          <div className="inventory-summary__grid">
            <div><strong>{totalUnits}</strong><span>Total units</span></div>
            <div><strong>{collected}</strong><span>Collected</span></div>
            <div><strong>{issued}</strong><span>Issued</span></div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => navigate("/app/blood-collection")}>Record collection</Button>
        </Card>
      </div>

      <div className="stat-grid">
        <StatCard label="Total units" value={totalUnits} icon="📦" tone="primary" />
        <StatCard label="Groups stocked" value={BLOOD_GROUPS.filter((g) => bank.groups[g] > 0).length} icon="🩸" tone="info" />
        <StatCard label="Collections (recent)" value={collected} icon="➕" tone="success" />
        <StatCard label="Issues (recent)" value={issued} icon="📤" tone="warning" />
        <StatCard label="Open transfers" value={transfers.filter((t) => t.status === "PENDING" || t.status === "APPROVED").length} icon="🚚" tone="neutral" />
        <StatCard label="Low stock" value={criticalCount + lowCount} icon="⚠️" tone="warning" />
      </div>

      <div className="dash-row">
        <Card className="chart-card">
          <h3>Inventory by blood group</h3>
          <DonutChart data={donutData} />
        </Card>
        <Card className="chart-card">
          <h3>Collections vs Issues</h3>
          <BarChart
            data={[
              { label: "Collected", value: collected },
              { label: "Issued", value: issued },
              { label: "Expired", value: 1 },
            ]}
          />
        </Card>
      </div>

      {/* Operations & alerts — links to the dedicated screens */}
      <div className="dash-row">
        <Card className={`dash-card ${criticalCount > 0 ? "dash-card--alert-danger" : ""}`}>
          <div className="dash-card__head">
            <h3>Low stock alerts</h3>
            <Badge tone={criticalCount > 0 ? "danger" : lowCount > 0 ? "warning" : "success"}>
              {criticalCount + lowCount} alert(s)
            </Badge>
          </div>
          <p className="muted-note">
            {criticalCount > 0
              ? `${criticalCount} group(s) at or below ${STOCK_THRESHOLDS.CRITICAL} units — critical.`
              : lowCount > 0
                ? `${lowCount} group(s) below ${STOCK_THRESHOLDS.LOW} units.`
                : "All groups above safe thresholds."}
          </p>
          <Button size="sm" variant="secondary" onClick={() => navigate("/app/stock-alerts")}>
            Open alerts →
          </Button>
        </Card>

        <Card className={`dash-card ${expiringSoon > 0 ? "dash-card--alert-warning" : ""}`}>
          <div className="dash-card__head">
            <h3>Expiring units</h3>
            <Badge tone={expiringSoon > 0 ? "warning" : "success"}>{expiringSoon} unit(s)</Badge>
          </div>
          <p className="muted-note">
            {expiringSoon} unit(s) expire within 3 days, {expiringWeek} more within a week.
            Issue the earliest-expiring batches first.
          </p>
          <Button size="sm" variant="secondary" onClick={() => navigate("/app/expiring-stock")}>
            Review batches →
          </Button>
        </Card>

        <Card className="dash-card">
          <div className="dash-card__head">
            <h3>Recent inquiries</h3>
            <Button size="sm" variant="ghost" onClick={() => navigate("/app/inquiries")}>All →</Button>
          </div>
          {pendingInquiries.length === 0 ? (
            <p className="muted-note">No pending hospital inquiries.</p>
          ) : (
            <div className="message-list">
              {pendingInquiries.slice(0, 3).map((q) => (
                <div key={q.id} className="message-item message-item--unread">
                  <div className="message-item__head">
                    <strong>{q.hospital}</strong>
                    <span className="blood-pill-sm" style={{ color: bloodGroupColor(q.group) }}>🩸 {q.group} · {q.units}u</span>
                  </div>
                  <small>{q.message}</small>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="dash-card">
        <div className="dash-card__head">
          <h3>Recent inventory movements</h3>
          <Button size="sm" variant="ghost" onClick={() => navigate("/app/inventory")}>All →</Button>
        </div>
        <div className="movement-list">
          {inventoryMovements.map((m) => (
            <div key={m.id} className="movement-item">
              <span className={`movement-item__type movement-item__type--${m.type}`}>
                {m.type === "collected" ? "➕ Collected" : m.type === "issued" ? "📤 Issued" : "🗑️ Expired"}
              </span>
              <span className="blood-pill-sm" style={{ color: bloodGroupColor(m.group) }}>🩸 {m.group}</span>
              <span>{m.units} units</span>
              <small>{formatDateTime(m.at)}</small>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
