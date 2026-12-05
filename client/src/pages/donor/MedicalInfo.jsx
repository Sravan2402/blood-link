import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { Alert, Button, Card, Field, SectionHeader } from "../../components/ui";

const DEFAULT_MEDICAL = {
  weight_kg: "",
  height_cm: "",
  hemoglobin: "",
  blood_pressure: "",
  medications: "",
  allergies: "",
  chronic_conditions: "",
  last_alcohol_date: "",
  smokes: false,
};

const KEY = "bloodlink:medical";

function load() {
  try {
    return { ...DEFAULT_MEDICAL, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULT_MEDICAL;
  }
}

// Medical Information Form — donor screening details kept private to the donor.
// Backend note: PUT /api/auth/profile/medical would persist this server-side.
export default function MedicalInfo() {
  const { isDemo } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState(load);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const weight = Number(form.weight_kg);
    if (form.weight_kg && (Number.isNaN(weight) || weight < 30 || weight > 250)) {
      setError("Weight must be between 30 and 250 kg.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      // Stored on-device until the medical endpoint is implemented.
      localStorage.setItem(KEY, JSON.stringify(form));
      await new Promise((r) => setTimeout(r, 350));
      notify("Medical information saved.", "success");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Medical Information"
        subtitle="Screening details staff use to verify your eligibility. Only share what you're comfortable with."
      />

      <Alert tone="info">
        🔒 Private by design — visible to blood bank staff only when you respond to a
        request, never to other donors.
      </Alert>

      <Card className="form-card">
        <form className="form-grid" onSubmit={save}>
          <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

          <Field label="Weight (kg)" hint="Minimum 50 kg is generally required to donate.">
            <input className="input" inputMode="numeric" placeholder="e.g. 68" value={form.weight_kg} onChange={update("weight_kg")} />
          </Field>
          <Field label="Height (cm)">
            <input className="input" inputMode="numeric" placeholder="e.g. 172" value={form.height_cm} onChange={update("height_cm")} />
          </Field>
          <Field label="Last hemoglobin reading (g/dL)" hint="12.5+ g/dL is typical for eligibility.">
            <input className="input" inputMode="decimal" placeholder="e.g. 13.8" value={form.hemoglobin} onChange={update("hemoglobin")} />
          </Field>
          <Field label="Blood pressure (systolic/diastolic)">
            <input className="input" placeholder="e.g. 120/80" value={form.blood_pressure} onChange={update("blood_pressure")} />
          </Field>
          <Field label="Current medications" hint="Comma-separated, or write 'None'.">
            <input className="input" placeholder="e.g. None" value={form.medications} onChange={update("medications")} />
          </Field>
          <Field label="Allergies">
            <input className="input" placeholder="e.g. Penicillin" value={form.allergies} onChange={update("allergies")} />
          </Field>
          <Field label="Chronic conditions">
            <input className="input" placeholder="e.g. None" value={form.chronic_conditions} onChange={update("chronic_conditions")} />
          </Field>
          <Field label="Last alcohol consumption">
            <input className="input" type="date" value={form.last_alcohol_date} onChange={update("last_alcohol_date")} />
          </Field>
          <label className="field field--inline">
            <input type="checkbox" checked={form.smokes} onChange={update("smokes")} />
            <span className="field__label">I smoke</span>
          </label>

          <div className="form-actions">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save medical information"}
            </Button>
            <span className="muted-note">
              {isDemo ? "Demo session — stored on this device." : "Stored on this device until the medical endpoint is available."}
            </span>
          </div>
        </form>
      </Card>
    </div>
  );
}
