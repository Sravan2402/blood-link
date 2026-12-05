import { useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import {
  Badge,
  Button,
  Card,
  DemoNotice,
  SectionHeader,
  StatCard,
  ToggleRow,
} from "../../components/ui";
import { BarChart, LineChart } from "../../components/kit";
import { aiPredictions } from "../../lib/mockData";
import { bloodGroupColor } from "../../lib/constants";

// Screen 13 — AI Insights. Marked "(planned)" in the reference design: the
// forecasting endpoint does not exist yet, so charts run on sample data.
const DEMAND_TREND = [
  { label: "Jun", value: 940 },
  { label: "Jul", value: 1080 },
  { label: "Aug", value: 1010 },
  { label: "Sep", value: 1220 },
  { label: "Oct", value: 1310 },
  { label: "Nov", value: 1420 },
];

export default function AIInsights() {
  const { notify } = useToast();
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [shortageAlerts, setShortageAlerts] = useState(true);

  const predictedDemand = aiPredictions.reduce((sum, p) => sum + p.predictedDemand, 0);
  const shortageCities = [...new Set(aiPredictions.filter((p) => p.shortage).map((p) => p.city))];

  return (
    <div className="page">
      <SectionHeader
        title={
          <>
            AI Insights <Badge tone="primary">PLANNED</Badge>
          </>
        }
        subtitle="Demand forecasting and shortage warnings — launching after the analytics service ships."
      />

      <DemoNotice endpoint="GET /api/insights/forecast">
        Charts run on sample data until the analytics endpoint is implemented.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Predicted demand (next 30 days)" value={predictedDemand.toLocaleString()} icon="📈" tone="primary" />
        <StatCard label="Cities with shortage risk" value={shortageCities.length} icon="🚨" tone="danger" />
        <StatCard label="Model confidence" value="85%" icon="🧠" tone="info" />
      </div>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Demand trend — last 6 months</h3>
          <LineChart data={DEMAND_TREND} />
          <p className="muted-note">Units requested per month across all partner hospitals.</p>
        </Card>

        <Card>
          <h3 className="card-title">Predicted demand by blood group</h3>
          <BarChart
            data={aiPredictions.map((p) => ({
              label: p.group,
              value: p.predictedDemand,
              color: bloodGroupColor(p.group),
            }))}
          />
          <p className="muted-note">
            Highest risk:{" "}
            {aiPredictions
              .filter((p) => p.shortage)
              .map((p) => `${p.group} in ${p.city}`)
              .join(", ") || "none"}
            .
          </p>
        </Card>
      </div>

      <Card>
        <h3 className="card-title">Forecast detail</h3>
        <div className="prediction-list">
          {aiPredictions.map((p) => (
            <div key={`${p.city}-${p.group}`} className="prediction-row">
              <div className="prediction-row__info">
                <strong>
                  <span style={{ color: bloodGroupColor(p.group) }}>{p.group}</span> · {p.city}
                </strong>
                <span>{p.predictedDemand.toLocaleString()} units · {p.confidence}% confidence</span>
              </div>
              <div className="prediction-row__bars">
                <div className="prediction-bar prediction-bar--demand" style={{ width: `${p.confidence}%` }} />
              </div>
              {p.shortage ? <Badge tone="danger">SHORTAGE RISK</Badge> : <Badge tone="success">STABLE</Badge>}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="card-title">Planned alerting</h3>
        <ToggleRow
          label="Weekly digest"
          description="Once live: a Monday summary of forecasts for your region."
          checked={weeklyDigest}
          onChange={setWeeklyDigest}
        />
        <ToggleRow
          label="Shortage warnings"
          description="Once live: notify you when a group is forecast to fall below 3 days of stock."
          checked={shortageAlerts}
          onChange={setShortageAlerts}
        />
        <Button
          variant="secondary"
          onClick={() => notify("You're on the launch list — we'll notify you when AI insights ship.", "success")}
        >
          Notify me at launch
        </Button>
      </Card>
    </div>
  );
}
