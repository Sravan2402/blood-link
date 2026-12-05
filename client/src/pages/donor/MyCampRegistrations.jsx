import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  StatCard,
} from "../../components/ui";
import { ConfirmDialog } from "../../components/kit";
import { bloodCamps } from "../../lib/mockData";
import { formatDate } from "../../lib/constants";

const KEY = "bloodlink:camp-registrations";

function loadRegs() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '["c-001"]');
  } catch {
    return ["c-001"];
  }
}

// My Camp Registrations — the donor's upcoming/past camp sign-ups.
export default function MyCampRegistrations() {
  const { notify } = useToast();
  const [regs, setRegs] = useState(loadRegs);
  const [cancelTarget, setCancelTarget] = useState(null);

  const registeredCamps = useMemo(
    () => bloodCamps.filter((c) => regs.includes(c.id)),
    [regs],
  );
  const upcoming = registeredCamps.filter((c) => c.status !== "completed");
  const past = registeredCamps.filter((c) => c.status === "completed");

  const cancel = () => {
    const next = regs.filter((id) => id !== cancelTarget.id);
    setRegs(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    notify(`Registration cancelled for “${cancelTarget.title}”.`, "info");
    setCancelTarget(null);
  };

  return (
    <div className="page">
      <SectionHeader
        title="My Camp Registrations"
        subtitle="Camps you've signed up for — cancel anytime before the date."
        action={<Button onClick={() => navigate("/app/blood-camps")}>Find camps</Button>}
      />

      <div className="stat-grid--3">
        <StatCard label="Upcoming registrations" value={upcoming.length} icon="🎪" tone="primary" />
        <StatCard label="Past camps" value={past.length} icon="🏁" tone="neutral" />
        <StatCard
          label="Units pledged"
          value={upcoming.length}
          hint="1 unit per registration"
          icon="🩸"
          tone="success"
        />
      </div>

      {registeredCamps.length === 0 ? (
        <EmptyState
          icon="🎟️"
          title="No registrations"
          message="You haven't registered for any donation camps yet."
          action={<Button onClick={() => navigate("/app/blood-camps")}>Browse camps</Button>}
        />
      ) : (
        <div className="request-list">
          {registeredCamps.map((c) => (
            <Card key={c.id} className="camp-card">
              <div className="camp-card__head">
                <span className="camp-card__poster">{c.poster}</span>
                <div>
                  <strong>{c.title}</strong>
                  <span className="request-card__meta">
                    <span>📅 {formatDate(c.date)}</span>
                    <span>🕘 {c.time}</span>
                    <span>📍 {c.location}, {c.city}</span>
                  </span>
                </div>
                <Badge
                  tone={c.status === "completed" ? "neutral" : c.status === "ongoing" ? "success" : "primary"}
                >
                  {c.status?.toUpperCase()}
                </Badge>
              </div>
              <div className="camp-card__footer">
                <span className="muted-note">
                  {c.registered}/{c.capacity} registered ·{" "}
                  {c.status !== "completed" ? `${c.capacity - c.registered} seats left` : "camp closed"}
                </span>
                <div className="row-actions">
                  <Button size="sm" variant="secondary" onClick={() => navigate("/app/blood-camps")}>
                    Camp details
                  </Button>
                  {c.status !== "completed" && (
                    <Button size="sm" variant="danger" onClick={() => setCancelTarget(c)}>
                      Cancel registration
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {cancelTarget && (
        <ConfirmDialog
          title="Cancel camp registration?"
          message={`Your seat for “${cancelTarget.title}” on ${formatDate(cancelTarget.date)} will be released to other donors.`}
          confirmLabel="Yes, cancel"
          onConfirm={cancel}
          onCancel={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}
