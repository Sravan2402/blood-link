import { useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  Field,
  SectionHeader,
} from "../../components/ui";
import { hospitals } from "../../lib/mockData";
import { BLOOD_GROUPS } from "../../lib/constants";

// Send Blood Request Interface — hospital → hospital blood request.
export default function SendHospitalRequest() {
  const { notify } = useToast();
  const route = useRoute();
  const presetTo = route.query.get("to") || hospitals[0]?.name || "";
  const [form, setForm] = useState({
    to: presetTo,
    group: "O+",
    component: "Whole Blood",
    units: 1,
    urgency: "HIGH",
    note: "",
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const send = async (e) => {
    e.preventDefault();
    if (!form.to) {
      setError("Choose a hospital to send the request to.");
      return;
    }
    if (Number(form.units) < 1) {
      setError("Units must be at least 1.");
      return;
    }
    setError("");
    setSending(true);
    try {
      await new Promise((r) => setTimeout(r, 500));
      notify(`Request sent to ${form.to} — ${form.units} unit(s) of ${form.group}.`, "success");
      navigate("/app/blood-transfers");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Send Request to Hospital"
        subtitle="Ask a partner hospital for blood directly — they confirm through transfers."
        action={<Button variant="secondary" onClick={() => navigate("/app/hospital-network")}>Hospital directory</Button>}
      />

      <Alert tone="info">
        🔔 Peer-to-peer hospital requests run on the coordination channel until the
        inter-hospital request endpoint ships; the receiving hospital sees it in
        “Incoming Hospital Requests”.
      </Alert>

      <Card className="form-card">
        <form className="form-grid" onSubmit={send}>
          <Alert tone="error" onClose={() => setError("")}>{error}</Alert>

          <Field label="To hospital">
            <select className="input" value={form.to} onChange={update("to")}>
              {hospitals.map((h) => <option key={h.id}>{h.name}</option>)}
            </select>
          </Field>
          <Field label="Blood group">
            <select className="input" value={form.group} onChange={update("group")}>
              {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Component">
            <select className="input" value={form.component} onChange={update("component")}>
              {["Whole Blood", "Packed Cells", "Platelets", "Plasma"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Units needed">
            <input className="input" type="number" min="1" value={form.units} onChange={update("units")} />
          </Field>
          <Field label="Urgency">
            <select className="input" value={form.urgency} onChange={update("urgency")}>
              {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
          <Field label="Note (optional)">
            <textarea className="input" rows={3} placeholder="Patient context, pickup time…" value={form.note} onChange={update("note")} />
          </Field>

          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={() => navigate("/app/hospital-network")}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending}>
              {sending ? "Sending…" : "Send request"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
