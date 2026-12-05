import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import { Button, Card, SectionHeader, StatCard, ToggleRow } from "../../components/ui";
import { formatDate } from "../../lib/constants";

const DAY = 86400e3;
const ELIGIBLE_AFTER_DAYS = 56;
const NOW = Date.now();

function nextEligible(lastDonation) {
  if (!lastDonation) return new Date();
  return new Date(new Date(lastDonation).getTime() + ELIGIBLE_AFTER_DAYS * DAY);
}

// Donation Reminder Interface — eligibility countdown + personal reminders.
export default function DonationReminders() {
  const { user, isDemo } = useAuth();
  const { notify } = useToast();

  const [lastDonation, setLastDonation] = useState("2026-10-14");
  const [channelPrefs, setChannelPrefs] = useState({
    inApp: true,
    email: true,
    sms: false,
  });
  const [reminderDays, setReminderDays] = useState(3);

  const eligibleOn = nextEligible(lastDonation);
  const daysLeft = Math.max(0, Math.ceil((eligibleOn - NOW) / DAY));
  const isEligible = daysLeft <= 0;

  const save = () => {
    // Reminders are device-local until the backend notifications endpoint exists.
    localStorage.setItem(
      "bloodlink:reminders",
      JSON.stringify({ lastDonation, channelPrefs, reminderDays }),
    );
    notify("Reminder settings saved.", "success");
  };

  return (
    <div className="page">
      <SectionHeader
        title="Donation Reminders"
        subtitle="Know when you're eligible again and never miss a chance to help."
        action={<Button variant="secondary" onClick={() => navigate("/app/blood-camps")}>Browse camps</Button>}
      />

      <div className="stat-grid--3">
        <StatCard
          label="Current status"
          value={isEligible ? "Eligible ✅" : `Wait ${daysLeft} day(s)`}
          icon="🗓️"
          tone={isEligible ? "success" : "warning"}
        />
        <StatCard
          label="Eligible again on"
          value={formatDate(eligibleOn.toISOString())}
          hint={`56-day interval after ${formatDate(lastDonation)}`}
          icon="⏭️"
          tone="info"
        />
        <StatCard label="Your blood group" value={user?.blood_group || "—"} icon="🩸" tone="primary" />
      </div>

      <div className="dash-row">
        <Card>
          <h3 className="card-title">Last donation date</h3>
          <p className="muted-note" style={{ marginBottom: 12 }}>
            Blood donation is safe every 56 days. Set your last donation date to
            activate the countdown {isDemo ? "(demo session uses the sample date)." : "."}
          </p>
          <input
            type="date"
            className="input"
            value={lastDonation}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setLastDonation(e.target.value)}
          />
          <Button className="reminders-save" onClick={save}>
            Save reminder settings
          </Button>
        </Card>

        <Card>
          <h3 className="card-title">Reminder channels</h3>
          <ToggleRow
            label="In-app notifications"
            description="Shown in your BloodLink notification center."
            checked={channelPrefs.inApp}
            onChange={(v) => setChannelPrefs((p) => ({ ...p, inApp: v }))}
          />
          <ToggleRow
            label="Email reminders"
            description={`Email me ${reminderDays} day(s) before I become eligible.`}
            checked={channelPrefs.email}
            onChange={(v) => setChannelPrefs((p) => ({ ...p, email: v }))}
          />
          <ToggleRow
            label="SMS reminders"
            description="Text message to your registered phone number."
            checked={channelPrefs.sms}
            onChange={(v) => setChannelPrefs((p) => ({ ...p, sms: v }))}
          />
          <label className="field" style={{ marginTop: 12 }}>
            <span className="field__label">Remind me before eligibility</span>
            <select
              className="input"
              value={reminderDays}
              onChange={(e) => setReminderDays(Number(e.target.value))}
            >
              <option value={1}>1 day before</option>
              <option value={3}>3 days before</option>
              <option value={7}>7 days before</option>
            </select>
          </label>
          <Button variant="secondary" onClick={save}>Save channels</Button>
        </Card>
      </div>
    </div>
  );
}
