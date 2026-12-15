import { useEffect, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { navigate } from "../../router/useRoute";
import {
  Alert,
  Button,
  Card,
  DemoNotice,
  Field,
  SectionHeader,
  ToggleRow,
} from "../../components/ui";
import { ConfirmDialog, PasswordField } from "../../components/kit";
import { notificationTypes } from "../../lib/mockData";

const PREFS_KEY = "bloodlink:prefs";

const DEFAULT_PREFS = {
  notifications: Object.fromEntries(notificationTypes.map((t) => [t.key, t.enabled])),
  channels: { inApp: true, email: true, sms: false },
  privacy: {
    show_profile: true,
    show_location: true,
    show_phone: false,
    show_last_donation: true,
  },
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      notifications: { ...DEFAULT_PREFS.notifications, ...(parsed.notifications || {}) },
      channels: { ...DEFAULT_PREFS.channels, ...(parsed.channels || {}) },
      privacy: { ...DEFAULT_PREFS.privacy, ...(parsed.privacy || {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function Settings() {
  const { user, isDemo, logout, refreshProfile } = useAuth();
  const { notify } = useToast();
  const [prefs, setPrefs] = useState(loadPrefs);

  // Profile form (saved through the real PUT /auth/profile endpoint).
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    city: "",
    address: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");

  // Password form (endpoint not implemented in the backend yet).
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState("");

  // Danger zone.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setForm({
      full_name: user?.full_name || "",
      phone: user?.phone || "",
      city: user?.city || "",
      address: user?.address || "",
    });
  }, [user]);

  const persistPrefs = (next) => {
    setPrefs(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    notify("Preferences saved.", "success");
  };

  const toggleNotification = (key, value) => {
    persistPrefs({ ...prefs, notifications: { ...prefs.notifications, [key]: value } });
  };

  const togglePrivacy = (key, value) => {
    persistPrefs({ ...prefs, privacy: { ...prefs.privacy, [key]: value } });
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setProfileError("Full name is required.");
      return;
    }
    setSavingProfile(true);
    setProfileError("");
    try {
      if (isDemo) {
        await new Promise((r) => setTimeout(r, 400));
        notify("Profile saved (demo session).", "success");
        return;
      }
      await api.put("/auth/profile", {
        full_name: form.full_name,
        phone: form.phone,
        city: form.city,
        address: form.address,
      });
      await refreshProfile();
      notify("Profile updated successfully.", "success");
    } catch (err) {
      setProfileError(err.response?.data?.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (!pwForm.current || !pwForm.next) {
      setPwError("Enter your current and new password.");
      return;
    }
    if (pwForm.next.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (pwForm.next !== pwForm.confirm) {
      setPwError("New passwords do not match.");
      return;
    }
    setPwError("");
    try {
      await api.patch("/auth/password", {
        current_password: pwForm.current,
        new_password: pwForm.next,
      });
      notify("Password updated. Please sign in with your new password.", "success");
      setPwForm({ current: "", next: "", confirm: "" });
      logout();
      navigate("/login");
    } catch (err) {
      setPwError(
        err?.response?.data?.message ||
          "Could not update the password. Check your current password and try again.",
      );
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      if (isDemo) {
        notify("Demo session — account deletion skipped.", "info");
        setDeleteOpen(false);
        return;
      }
      await api.delete("/auth/profile");
      logout();
      notify("Your account has been deleted.", "info");
      navigate("/login");
    } catch (err) {
      notify(err.response?.data?.message || "Could not delete the account.", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <SectionHeader
        title="Settings & Privacy"
        subtitle="Manage your account, notifications, privacy controls, and security."
      />

      <div className="settings-grid">
        {/* Account */}
        <Card className="settings-card">
          <h3 className="card-title">Account</h3>
          <Alert tone="error" onClose={() => setProfileError("")}>{profileError}</Alert>
          <form className="form-grid" onSubmit={saveProfile}>
            <Field label="Full name">
              <input
                className="input"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 …"
              />
            </Field>
            <Field label="City">
              <input
                className="input"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Hyderabad"
              />
            </Field>
            <Field label="Address">
              <input
                className="input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street / area"
              />
            </Field>
            <div className="form-actions">
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? "Saving…" : "Save changes"}
              </Button>
              <span className="muted-note">
                Signed in as {user?.email} · {user?.role}
              </span>
            </div>
          </form>
        </Card>

        {/* Notifications */}
        <Card className="settings-card">
          <h3 className="card-title">Notification preferences</h3>
          {notificationTypes.map((t) => (
            <ToggleRow
              key={t.key}
              label={t.label}
              checked={prefs.notifications[t.key]}
              onChange={(v) => toggleNotification(t.key, v)}
            />
          ))}
          <div className="divider"><span>channels</span></div>
          <ToggleRow
            label="In-app notifications"
            description="Bell + notification center inside BloodLink."
            checked={prefs.channels.inApp}
            onChange={(v) => persistPrefs({ ...prefs, channels: { ...prefs.channels, inApp: v } })}
          />
          <ToggleRow
            label="Email notifications"
            description="Important alerts emailed to your registered address."
            checked={prefs.channels.email}
            onChange={(v) => persistPrefs({ ...prefs.channels, email: v })}
          />
          <ToggleRow
            label="SMS notifications"
            description="Critical emergencies and donation reminders by text."
            checked={prefs.channels.sms}
            onChange={(v) => persistPrefs({ ...prefs.channels, sms: v })}
          />
          <DemoNotice endpoint="PUT /api/auth/preferences">
            Stored on this device until the preferences endpoint is available.
          </DemoNotice>
        </Card>

        {/* Privacy */}
        <Card className="settings-card">
          <h3 className="card-title">Privacy controls</h3>
          <ToggleRow
            label="Visible profile"
            description="Show your name and avatar to hospitals you respond to."
            checked={prefs.privacy.show_profile}
            onChange={(v) => togglePrivacy("show_profile", v)}
          />
          <ToggleRow
            label="Share approximate location"
            description="Used for nearby donor matching only — never tracked live."
            checked={prefs.privacy.show_location}
            onChange={(v) => togglePrivacy("show_location", v)}
          />
          <ToggleRow
            label="Show phone number"
            description="Hospitals can contact you directly by phone."
            checked={prefs.privacy.show_phone}
            onChange={(v) => togglePrivacy("show_phone", v)}
          />
          <ToggleRow
            label="Show last donation date"
            description="Helps staff verify your eligibility faster."
            checked={prefs.privacy.show_last_donation}
            onChange={(v) => togglePrivacy("show_last_donation", v)}
          />
          <DemoNotice endpoint="PUT /api/auth/preferences">
            Stored on this device until the preferences endpoint is available.
          </DemoNotice>
        </Card>

        {/* Security */}
        <Card className="settings-card">
          <h3 className="card-title">Security</h3>
          <Alert tone="error" onClose={() => setPwError("")}>{pwError}</Alert>
          <form className="form-grid" onSubmit={changePassword}>
            <PasswordField
              label="Current password"
              value={pwForm.current}
              onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
              autoComplete="current-password"
            />
            <PasswordField
              label="New password"
              value={pwForm.next}
              onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
              autoComplete="new-password"
            />
            <PasswordField
              label="Confirm new password"
              value={pwForm.confirm}
              onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
              autoComplete="new-password"
            />
            <div className="form-actions">
              <Button type="submit" variant="secondary">Update password</Button>
            </div>
          </form>
        </Card>

        {/* Danger zone */}
        <Card className="settings-card settings-card--danger">
          <h3 className="card-title">Danger zone</h3>
          <p className="muted-note">
            Permanently delete your BloodLink account and remove all your data.
            This action cannot be undone.
          </p>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete account
          </Button>
        </Card>
      </div>

      {deleteOpen && (
        <ConfirmDialog
          title="Delete account?"
          message="This permanently deletes your BloodLink account and data. Are you absolutely sure?"
          confirmLabel={deleting ? "Deleting…" : "Yes, delete account"}
          onConfirm={deleteAccount}
          onCancel={() => setDeleteOpen(false)}
        />
      )}
    </div>
  );
}
