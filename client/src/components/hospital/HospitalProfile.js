import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { updateProfile, updateLocation, changePassword } from '../../api/auth';
import { showToast } from '../common/Toast';
import useGeolocation from '../../hooks/useGeolocation';

function EyeIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}
function PasswordInput({ id, label, value, onChange }) {
  const [show, setShow] = useState(false);
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} type={show ? 'text' : 'password'} className="form-input"
          value={value} onChange={onChange} style={{ paddingRight: 44 }} />
        <button type="button" onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-400)', display: 'flex', padding: 0 }}>
          {show ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </div>
  );
}

export default function HospitalProfile() {
  const { user, refreshUser } = useAuth();
  const { getLocation, locating } = useGeolocation();
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', hospitalName: user?.hospitalName || '', hospitalAddress: user?.hospitalAddress || '' });
  const [locForm, setLocForm] = useState({
    latitude: user?.location?.coordinates?.[1] || '',
    longitude: user?.location?.coordinates?.[0] || '',
    city: user?.location?.city || '',
    address: user?.location?.address || '',
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);

  // Auto-detect on mount if no saved location
  useEffect(() => {
    const hasLocation = user?.location?.coordinates && user.location.coordinates[0] !== 0;
    if (!hasLocation) handleGetLoc(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(form);
      await refreshUser();
      showToast('Profile updated!', 'success');
    } catch { showToast('Error', 'error'); } finally { setSaving(false); }
  };

  const handleLocation = async (e) => {
    e.preventDefault();
    if (!locForm.latitude || !locForm.longitude) { showToast('Enter coordinates', 'error'); return; }
    setSaving(true);
    try {
      await updateLocation({ latitude: locForm.latitude, longitude: locForm.longitude, city: locForm.city, address: locForm.address });
      await refreshUser();
      showToast('Location updated!', 'success');
    } catch { showToast('Error', 'error'); } finally { setSaving(false); }
  };

  const handleGetLoc = async (silent = false) => {
    try {
      const loc = await getLocation();
      setLocForm({ latitude: loc.latitude, longitude: loc.longitude, city: loc.city, address: loc.address });
      if (!silent) showToast(`📍 Location: ${loc.city || 'detected'}`, 'success');
    } catch (err) {
      if (!silent) showToast(err.message, 'error');
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) { showToast('Passwords do not match', 'error'); return; }
    setSaving(true);
    try {
      await changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      showToast('Password changed!', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) { showToast(err.response?.data?.message || 'Error', 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Hospital Profile</h1>
        <p className="page-subtitle">Manage your hospital information</p>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Hospital Information</h2>
          <form onSubmit={handleSave}>
            {[
              { id: 'hname', label: 'Contact Name', key: 'name' },
              { id: 'hphone', label: 'Phone', key: 'phone' },
              { id: 'hhospital', label: 'Hospital Name', key: 'hospitalName' },
              { id: 'haddress', label: 'Hospital Address', key: 'hospitalAddress' },
            ].map((f) => (
              <div className="form-group" key={f.id}>
                <label className="form-label" htmlFor={f.id}>{f.label}</label>
                <input id={f.id} className="form-input" value={form[f.key]}
                  onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))} />
              </div>
            ))}
            <button type="submit" className="btn btn-primary btn-full" disabled={saving}>Save</button>
          </form>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Hospital Location</h2>
          {locating && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '10px 12px', marginBottom: 12, fontSize: 13, color: '#1e40af' }}>
              <div style={{ width: 14, height: 14, border: '2px solid #93c5fd', borderTop: '2px solid #1e40af', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
              Detecting your location…
            </div>
          )}

          {/* Address display box */}
          <div style={{ background: 'var(--gray-50)', border: `1.5px solid ${locForm.latitude ? 'var(--green-500)' : 'var(--gray-200)'}`, borderRadius: 10, padding: '12px 14px', marginBottom: 14, minHeight: 60, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <span style={{ fontSize: 18, marginTop: 1 }}>📍</span>
            <div style={{ flex: 1 }}>
              {locForm.address ? (
                <>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--gray-800)', marginBottom: 2 }}>{locForm.city || 'Detected Location'}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.5 }}>{locForm.address}</div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--gray-400)', fontStyle: 'italic' }}>No location set. Click below to detect.</div>
              )}
            </div>
          </div>

          <form onSubmit={handleLocation}>
            <div className="form-group">
              <label className="form-label" htmlFor="hcity">City / Area (editable)</label>
              <input id="hcity" className="form-input" value={locForm.city}
                onChange={(e) => setLocForm((p) => ({ ...p, city: e.target.value }))} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => handleGetLoc(false)} className="btn btn-secondary" style={{ flex: 1 }} disabled={locating}>
                {locating ? '⏳ Detecting…' : '📍 Use Current Location'}
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving || locating || !locForm.latitude}>Save</button>
            </div>
          </form>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20, maxWidth: 480 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Change Password</h2>
        <form onSubmit={handlePassword}>
          <PasswordInput id="hpwc" label="Current Password" value={pwForm.currentPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))} />
          <PasswordInput id="hpwn" label="New Password" value={pwForm.newPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))} />
          <PasswordInput id="hpwcf" label="Confirm New Password" value={pwForm.confirmPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))} />
          <button type="submit" className="btn btn-primary btn-full" disabled={saving}>Change Password</button>
        </form>
      </div>
    </div>
  );
}
