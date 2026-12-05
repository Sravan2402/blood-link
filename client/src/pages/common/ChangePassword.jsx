import { useState } from "react";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  DemoNotice,
  SectionHeader,
} from "../../components/ui";
import { PasswordField } from "../../components/kit";

// Change Password — dedicated page (also available inside Settings).
// Backend note: PATCH /api/auth/password is not implemented yet.
export default function ChangePassword() {
  const { notify } = useToast();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.current || !form.next) {
      setError("Enter your current and new password.");
      return;
    }
    if (form.next.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (form.next !== form.confirm) {
      setError("New passwords do not match.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await new Promise((r) => setTimeout(r, 400));
      notify(
        "Password change requires the backend endpoint (PATCH /api/auth/password) — request reported.",
        "info",
      );
      setForm({ current: "", next: "", confirm: "" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Change Password"
        subtitle="Choose a strong password you don't use anywhere else."
        action={<Button variant="secondary" onClick={() => navigate("/app/settings")}>← All settings</Button>}
      />

      <Card className="form-card">
        <form className="form-grid" onSubmit={submit}>
          <Alert tone="error" onClose={() => setError("")}>{error}</Alert>
          <PasswordField
            label="Current password"
            value={form.current}
            onChange={update("current")}
            autoComplete="current-password"
          />
          <PasswordField
            label="New password"
            value={form.next}
            onChange={update("next")}
            autoComplete="new-password"
            hint="Minimum 8 characters."
          />
          <PasswordField
            label="Confirm new password"
            value={form.confirm}
            onChange={update("confirm")}
            autoComplete="new-password"
          />
          <div className="form-actions">
            <Button type="submit" disabled={saving}>
              {saving ? "Updating…" : "Update password"}
            </Button>
            <span className="muted-note">Sessions stay signed in until the JWT expires (4 h).</span>
          </div>
        </form>
        <DemoNotice endpoint="PATCH /api/auth/password">
          The backend does not expose a password-change endpoint yet — validation runs
          here and the request is reported.
        </DemoNotice>
      </Card>
    </div>
  );
}
