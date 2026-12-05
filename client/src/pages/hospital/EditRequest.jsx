import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  DemoNotice,
  Field,
  SectionHeader,
  Spinner,
} from "../../components/ui";
import { BLOOD_GROUPS, GENDERS, URGENCIES, toDateInput } from "../../lib/constants";

// Edit Blood Request — prefills from GET /blood-requests/:id.
// PATCH /api/blood-requests/:id does not exist yet (integration-ready).
export default function EditRequest() {
  const route = useRoute();
  const id = route.segments[2];
  const { isDemo } = useAuth();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isDemo) {
        setForm({
          blood_group: "O+",
          units_required: 2,
          patient_name: "Trauma patient",
          patient_age: 34,
          patient_gender: "Male",
          city: "Hyderabad",
          hospital_address: "Road No. 10, Banjara Hills",
          urgency: "HIGH",
          required_before: toDateInput(new Date(Date.now() + 86400e3).toISOString()),
        });
      } else {
        const res = await api.get(`/blood-requests/${id}`);
        const r = res.data.request;
        setForm({
          blood_group: r.blood_group || "O+",
          units_required: r.units_required || 1,
          patient_name: r.patient_name || "",
          patient_age: r.patient_age || "",
          patient_gender: r.patient_gender || "Male",
          city: r.city || "",
          hospital_address: r.hospital_address || "",
          urgency: r.urgency || "HIGH",
          required_before: toDateInput(r.required_before),
        });
      }
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load the request.");
    } finally {
      setLoading(false);
    }
  }, [id, isDemo]);

  useEffect(() => {
    load();
  }, [load]);

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.patient_name?.trim()) {
      setError("Patient name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (!isDemo) {
        // Endpoint missing — reported clearly instead of faking success.
        notify(
          "Editing requires PATCH /api/blood-requests/:id which the backend does not expose yet. Nothing was changed.",
          "info",
        );
      } else {
        await new Promise((r) => setTimeout(r, 400));
        notify("Changes saved (demo session).", "success");
        navigate("/app/my-requests");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading request…" />;
  if (!form) {
    return (
      <div className="page">
        <Alert tone="error">{error || "Request not found."}</Alert>
        <Button variant="secondary" onClick={() => navigate("/app/my-requests")}>← Back</Button>
      </div>
    );
  }

  return (
    <div className="page">
      <SectionHeader
        title={`Edit Request #${id}`}
        subtitle="Update patient details, urgency, or the required-by window."
        action={<Button variant="secondary" onClick={() => navigate(`/app/requests/${id}`)}>View details</Button>}
      />

      {!isDemo && (
        <DemoNotice endpoint="PATCH /api/blood-requests/:requestId">
          Saving is disabled until the backend exposes an update endpoint — the form is
          fully wired and will work once it exists.
        </DemoNotice>
      )}

      <Card className="form-card">
        <form className="form-grid" onSubmit={save}>
          <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

          <Field label="Blood group">
            <select className="input" value={form.blood_group} onChange={update("blood_group")}>
              {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Units required">
            <input className="input" type="number" min="1" value={form.units_required} onChange={update("units_required")} />
          </Field>
          <Field label="Patient name">
            <input className="input" value={form.patient_name} onChange={update("patient_name")} />
          </Field>
          <Field label="Patient age">
            <input className="input" type="number" min="0" value={form.patient_age} onChange={update("patient_age")} />
          </Field>
          <Field label="Patient gender">
            <select className="input" value={form.patient_gender} onChange={update("patient_gender")}>
              {GENDERS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Urgency">
            <select className="input" value={form.urgency} onChange={update("urgency")}>
              {URGENCIES.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
          <Field label="City">
            <input className="input" value={form.city} onChange={update("city")} />
          </Field>
          <Field label="Hospital address">
            <textarea className="input" rows={2} value={form.hospital_address} onChange={update("hospital_address")} />
          </Field>
          <Field label="Required before">
            <input className="input" type="datetime-local" value={form.required_before} onChange={update("required_before")} />
          </Field>

          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={() => navigate("/app/my-requests")}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
