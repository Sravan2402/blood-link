import { useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import { Alert, Button, Card, SectionHeader } from "../../components/ui";
import { PasswordField } from "../../components/kit";

// Change Password — dedicated page (also available inside Settings).
// PATCH /api/auth/password verifies the current password, stores the new
// one, and revokes every existing session for this user server-side.
export default function ChangePassword() {
  const { notify } = useToast();
  const { logout } = useAuth();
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
      await api.patch("/auth/password", {
        current_password: form.current,
        new_password: form.next,
      });
      notify("Password updated. Please sign in with your new password.", "success");
      setForm({ current: "", next: "", confirm: "" });
      logout();
      navigate("/login");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Could not update the password. Check your current password and try again.",
      );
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
            <span className="muted-note">All sessions are signed out when the password changes.</span>
          </div>
        </form>
      </Card>
    </div>
  );
}
