import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import {
  Alert,
  Card,
  DemoNotice,
  SectionHeader,
  Spinner,
  StatCard,
} from "../../components/ui";
import { BarChart, DonutChart, Table } from "../../components/kit";
import { bloodGroupColor, formatDate } from "../../lib/constants";

export default function HospitalReports() {
  const { isDemo } = useAuth();
  const [requests, setRequests] = useState([]);
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setRequests([
          { request_id: "r-1", blood_group: "O+", urgency: "CRITICAL", status: "COMPLETED", units_required: 2, created_at: "2026-11-02" },
          { request_id: "r-2", blood_group: "A+", urgency: "HIGH", status: "COMPLETED", units_required: 1, created_at: "2026-11-09" },
          { request_id: "r-3", blood_group: "B+", urgency: "MEDIUM", status: "OPEN", units_required: 3, created_at: "2026-11-21" },
          { request_id: "r-4", blood_group: "AB-", urgency: "LOW", status: "CANCELLED", units_required: 1, created_at: "2026-11-15" },
          { request_id: "r-5", blood_group: "O-", urgency: "HIGH", status: "MATCHED", units_required: 2, created_at: "2026-11-24" },
        ]);
        setDonations([
          { donation_id: "d-1", donor_name: "Ravi Kumar", blood_group: "O+", units_donated: 2, donated_at: "2026-11-03" },
          { donation_id: "d-2", donor_name: "Priya Sharma", blood_group: "A+", units_donated: 1, donated_at: "2026-11-10" },
        ]);
      } else {
        const [reqRes, donRes] = await Promise.all([
          api.get("/blood-requests/my"),
          api.get("/blood-requests/hospitals/my-donations").catch(() => ({ data: { donations: [] } })),
        ]);
        setRequests(reqRes.data.requests || []);
        setDonations(donRes.data.donations || donRes.data.history || []);
      }
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, [isDemo]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const byStatus = (s) => requests.filter((r) => r.status === s).length;
    const byGroup = {};
    requests.forEach((r) => {
      byGroup[r.blood_group] = (byGroup[r.blood_group] || 0) + (r.units_required || 0);
    });
    const monthly = {};
    requests.forEach((r) => {
      const key = new Date(r.created_at).toLocaleDateString(undefined, { month: "short" });
      monthly[key] = (monthly[key] || 0) + (r.units_required || 1);
    });
    return {
      total: requests.length,
      completed: byStatus("COMPLETED"),
      open: byStatus("OPEN"),
      cancelled: byStatus("CANCELLED"),
      unitsRequested: requests.reduce((s, r) => s + (r.units_required || 0), 0),
      unitsReceived: donations.reduce((s, d) => s + (d.units_donated || 1), 0),
      groupData: Object.entries(byGroup).map(([g, v]) => ({
        label: g,
        value: v,
        color: bloodGroupColor(g),
      })),
      monthlyData: Object.entries(monthly).map(([label, value]) => ({ label, value })),
      completionRate: requests.length
        ? Math.round((byStatus("COMPLETED") / requests.length) * 100)
        : 0,
    };
  }, [requests, donations]);

  if (loading) return <Spinner label="Building reports…" />;

  return (
    <div className="page">
      <SectionHeader
        title="Reports"
        subtitle="Request volumes, fulfilment, and donor response for your hospital."
      />

      <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

      <div className="stat-grid--4">
        <StatCard label="Total requests" value={stats.total} icon="📋" tone="primary" />
        <StatCard label="Completed" value={stats.completed} icon="✅" tone="success" />
        <StatCard label="Units received" value={stats.unitsReceived} icon="🩸" tone="danger" />
        <StatCard label="Completion rate" value={`${stats.completionRate}%`} icon="📈" tone="info" />
      </div>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Units requested by blood group</h3>
          {stats.groupData.length ? (
            <BarChart data={stats.groupData} />
          ) : (
            <p className="muted-note">No request data yet.</p>
          )}
        </Card>
        <Card>
          <h3 className="card-title">Monthly request volume</h3>
          {stats.monthlyData.length ? (
            <BarChart data={stats.monthlyData} color="var(--info)" />
          ) : (
            <p className="muted-note">No request data yet.</p>
          )}
        </Card>
      </div>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Request outcomes</h3>
          <DonutChart
            size={200}
            data={[
              { label: "Completed", value: stats.completed, color: "var(--success)" },
              { label: "Open", value: stats.open, color: "var(--primary)" },
              {
                label: "In progress",
                value: requests.filter((r) => ["ACCEPTED", "MATCHED"].includes(r.status)).length,
                color: "var(--info)",
              },
              { label: "Cancelled", value: stats.cancelled, color: "var(--border-strong)" },
            ]}
          />
        </Card>
        <Card>
          <h3 className="card-title">Recent donations received</h3>
          {donations.length === 0 ? (
            <p className="muted-note">No donations recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <Table
                rowKey={(d) => d.donation_id}
                emptyMessage="No donations recorded."
                columns={[
                  { key: "donor_name", label: "Donor" },
                  {
                    key: "blood_group",
                    label: "Group",
                    render: (d) => (
                      <span className="blood-pill-sm" style={{ color: bloodGroupColor(d.blood_group) }}>
                        🩸 {d.blood_group}
                      </span>
                    ),
                  },
                  { key: "units_donated", label: "Units", align: "center" },
                  { key: "donated_at", label: "Date", render: (d) => formatDate(d.donated_at) },
                ]}
                rows={donations.slice(0, 6)}
              />
            </div>
          )}
        </Card>
      </div>

      {!isDemo && (
        <DemoNotice endpoint="GET /api/reports/hospital">
          This report is aggregated client-side from existing endpoints today.
        </DemoNotice>
      )}
    </div>
  );
}
