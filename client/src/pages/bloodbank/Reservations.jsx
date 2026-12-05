import { useMemo, useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Badge,
  Button,
  Card,
  DemoNotice,
  EmptyState,
  Field,
  Modal,
  SectionHeader,
  StatCard,
} from "../../components/ui";
import { ConfirmDialog } from "../../components/kit";
import { bloodGroupColor, formatDate } from "../../lib/constants";
import { bloodBanks } from "../../lib/mockData";

const KEY = "bloodlink:reservations";

function loadReservations() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

// Blood Reservation Interface — hold units for a pending hospital request.
export default function Reservations() {
  const { notify } = useToast();
  const [reservations, setReservations] = useState(loadReservations);
  const [open, setOpen] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState(null);
  const [form, setForm] = useState({ hospital: "", group: "O+", units: 1, holdUntil: "" });

  const stock = bloodBanks[0].groups;

  const submit = () => {
    const units = Number(form.units);
    if (!form.hospital) {
      notify("Choose the hospital holding the reservation.", "error");
      return;
    }
    if (!units || units < 1) {
      notify("Enter a valid unit count.", "error");
      return;
    }
    if (units > (stock[form.group] || 0)) {
      notify(`Only ${stock[form.group] || 0} units of ${form.group} are in stock.`, "error");
      return;
    }
    const next = [
      {
        id: `res-${Date.now()}`,
        hospital: form.hospital,
        group: form.group,
        units,
        holdUntil: form.holdUntil || null,
        createdAt: new Date().toISOString(),
        status: "HELD",
      },
      ...reservations,
    ];
    setReservations(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    notify(`${units} unit(s) of ${form.group} reserved for ${form.hospital}.`, "success");
    setOpen(false);
  };

  const release = () => {
    const next = reservations.map((r) =>
      r.id === releaseTarget.id ? { ...r, status: "RELEASED" } : r,
    );
    setReservations(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    notify(`Reservation for ${releaseTarget.hospital} released — units back in stock.`, "info");
    setReleaseTarget(null);
  };

  const held = reservations.filter((r) => r.status === "HELD");
  const heldUnits = useMemo(() => held.reduce((a, r) => a + r.units, 0), [held]);

  return (
    <div className="page">
      <SectionHeader
        title="Blood Reservations"
        subtitle="Hold units for hospitals awaiting confirmation — reserved units can't be issued elsewhere."
        action={<Button onClick={() => setOpen(true)}>+ New reservation</Button>}
      />

      <DemoNotice endpoint="GET /api/blood-banks/reservations">
        Reservations are stored on this device until the endpoint exists.
      </DemoNotice>

      <div className="stat-grid--3">
        <StatCard label="Active holds" value={held.length} icon="🔒" tone="warning" />
        <StatCard label="Units reserved" value={heldUnits} icon="🩸" tone="primary" />
        <StatCard label="Released" value={reservations.length - held.length} icon="🔓" tone="neutral" />
      </div>

      {reservations.length === 0 ? (
        <EmptyState
          icon="🔒"
          title="No reservations"
          message="Reserve units when a hospital inquiry is close to confirmation."
          action={<Button onClick={() => navigate("/app/inquiries")}>Check inquiries</Button>}
        />
      ) : (
        <div className="request-list">
          {reservations.map((r) => (
            <Card key={r.id} className="request-card">
              <div className="request-card__head">
                <span
                  className="blood-pill"
                  style={{ background: `${bloodGroupColor(r.group)}1a`, color: bloodGroupColor(r.group) }}
                >
                  🩸 {r.group} · {r.units}u
                </span>
                <Badge tone={r.status === "HELD" ? "warning" : "neutral"}>{r.status}</Badge>
              </div>
              <div className="request-card__body">
                <h3 className="request-card__title">{r.hospital}</h3>
                <div className="request-card__meta">
                  <span>🗓️ held since {formatDate(r.createdAt)}</span>
                  {r.holdUntil && <span>⏳ hold until {formatDate(r.holdUntil)}</span>}
                </div>
              </div>
              {r.status === "HELD" && (
                <div className="request-card__footer">
                  <Button size="sm" variant="secondary" onClick={() => setReleaseTarget(r)}>
                    Release to stock
                  </Button>
                  <Button size="sm" onClick={() => navigate("/app/blood-issues")}>
                    Issue blood
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {open && (
        <Modal
          title="New reservation"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={submit}>Reserve units</Button>
            </>
          }
        >
          <Field label="Hospital">
            <input
              className="input"
              placeholder="e.g. City Care Hospital"
              value={form.hospital}
              onChange={(e) => setForm({ ...form, hospital: e.target.value })}
            />
          </Field>
          <Field label="Blood group" hint={`In stock: ${stock[form.group] || 0} units`}>
            <select
              className="input"
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value })}
            >
              {Object.keys(stock).map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Units to reserve">
            <input
              className="input"
              type="number"
              min="1"
              value={form.units}
              onChange={(e) => setForm({ ...form, units: e.target.value })}
            />
          </Field>
          <Field label="Hold until (optional)">
            <input
              className="input"
              type="date"
              value={form.holdUntil}
              onChange={(e) => setForm({ ...form, holdUntil: e.target.value })}
            />
          </Field>
        </Modal>
      )}

      {releaseTarget && (
        <ConfirmDialog
          title="Release this reservation?"
          message={`${releaseTarget.units} unit(s) of ${releaseTarget.group} will return to general stock.`}
          confirmLabel="Yes, release"
          tone="primary"
          onConfirm={release}
          onCancel={() => setReleaseTarget(null)}
        />
      )}
    </div>
  );
}
