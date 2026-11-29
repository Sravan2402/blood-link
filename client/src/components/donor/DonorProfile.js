import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { updateProfile, updateLocation, changePassword } from '../../api/auth';
import { showToast } from '../common/Toast';
import useGeolocation from '../../hooks/useGeolocation';

// Eye icons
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

export default function DonorProfile() {
  const { user, refreshUser } = useAuth();
  const { getLocation, locating, locError } = useGeolocation();

  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '', age: user?.age || '', weight: user?.weight || '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  // Location state — only store address display, coords are internal
  const [locData, setLocData] = useState({
    latitude: user?.location?.coordinates?.[1] || null,
    longitude: user?.location?.coordinates?.[0] || null,
    city: user?.location?.city || '',
    address: user?.location?.address || '',
  });

  const [saving, setSaving] = useState(false);

  // Auto-detect on mount if no saved location
  useEffect(() => {
    const hasLocation = locData.latitude && locData.latitude !== 0;
    if (!hasLocation) autoDetect(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const autoDetect = async (silent = false) => {
    try {
      const loc = await getLocation();
      setLocData({ latitude: loc.latitude, longitude: loc.longitude, city: loc.city, address: loc.address });
      if (!silent) showToast(`📍 Location detected: ${loc.city || 'your area'}`, 'success');
    } catch (err) {
      if (!silent) showToast(err.message, 'error');
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(form);
      await refreshUser();
      showToast('Profile updated!', 'success');
    } catch { showToast('Failed to update profile', 'error'); }
    finally { setSaving(false); }
  };

  const handleLocationSave = async (e) => {
    e.preventDefault();
    if (!locData.latitude || !locData.longitude) { showToast('Please detect your location first', 'error'); return; }
    setSaving(true);
    try {
      await updateLocation({ latitude: locData.latitude, longitude: locData.longitude, city: locData.city, address: locData.address });
      await refreshUser();
      showToast('Location saved!', 'success');
    } catch { showToast('Failed to update location', 'error'); }
    finally { setSaving(false); }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) { showToast('Passwords do not match', 'error'); return; }
    setSaving(true);
    try {
      await changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      showToast('Password changed!', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) { showToast(err.response?.data?.message || 'Error', 'error'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">My Profile</h1>
        <p className="page-subtitle">Update your personal information</p>
      </div>

      {/* Donor card */}
      <div className="card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--red-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>👤</div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{user?.name}</div>
          <div style={{ fontSize: 13, color: 'var(--gray-500)' }}>{user?.email}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            {user?.bloodGroup && <span className="blood-badge blood-badge-sm">{user.bloodGroup}</span>}
            {user?.donorId && <span style={{ fontSize: 12, background: 'var(--gray-100)', padding: '2px 8px', borderRadius: 6, fontFamily: 'monospace' }}>ID: {user.donorId}</span>}
            <span style={{ fontSize: 12, color: user?.isAvailable ? 'var(--green-600)' : 'var(--gray-400)', fontWeight: 600 }}>
              {user?.isAvailable ? '● Available' : '● Unavailable'}
            </span>
          </div>
        </div>
        {user?.fakeRequestWarnings > 0 && (
          <div style={{ marginLeft: 'auto', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 14px' }}>
            <div style={{ fontSize: 13, color: '#92400e', fontWeight: 600 }}>⚠️ Warnings: {user.fakeRequestWarnings}/3</div>
          </div>
        )}
      </div>

      <div className="grid-2">
        {/* Personal info */}
        <div className="card">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Personal Information</h2>
          <form onSubmit={handleProfileSave}>
            <div className="form-group">
              <label className="form-label" htmlFor="pname">Full Name</label>
              <input id="pname" className="form-input" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pphone">Phone</label>
              <input id="pphone" className="form-input" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="page">Age</label>
                <input id="page" type="number" className="form-input" value={form.age} onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))} min="18" max="65" />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="pweight">Weight (kg)</label>
                <input id="pweight" type="number" className="form-input" value={form.weight} onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))} min="45" />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={saving}>Save Changes</button>
          </form>
        </div>

        {/* Location — address only, no lat/lng visible */}
        <div className="card">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>My Location</h2>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 14 }}>
            Used to find nearby blood requests and alert you in emergencies.
          </p>

          {locating && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '12px 14px', marginBottom: 14, fontSize: 13, color: '#1e40af' }}>
              <div style={{ width: 14, height: 14, border: '2px solid #93c5fd', borderTop: '2px solid #1e40af', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
              Detecting your location…
            </div>
          )}

          {locError && !locating && (
            <div style={{ background: '#fee2e2', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 13, color: '#991b1b' }}>
              ⚠️ {locError}
            </div>
          )}

          {/* Address display box */}
          <div style={{ background: 'var(--gray-50)', border: '1.5px solid var(--gray-200)', borderRadius: 10, padding: '14px 16px', marginBottom: 16, minHeight: 64, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <span style={{ fontSize: 20, marginTop: 1 }}>📍</span>
            <div style={{ flex: 1 }}>
              {locData.address ? (
                <>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--gray-800)', marginBottom: 2 }}>
                    {locData.city || 'Current Location'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.5 }}>
                    {locData.address}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--gray-400)', fontStyle: 'italic' }}>
                  No location set yet. Click below to detect.
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleLocationSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="pcity">City / Area (editable)</label>
              <input id="pcity" className="form-input" placeholder="e.g. Hyderabad"
                value={locData.city}
                onChange={(e) => setLocData((p) => ({ ...p, city: e.target.value }))} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => autoDetect(false)} className="btn btn-secondary" style={{ flex: 1 }} disabled={locating} aria-busy={locating}>
                {locating ? '⏳ Detecting…' : '📍 Use Current Location'}
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving || locating || !locData.latitude}>
                Save
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Change password */}
      <div className="card" style={{ marginTop: 20, maxWidth: 480 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Change Password</h2>
        <form onSubmit={handlePasswordChange}>
          <PasswordInput id="pwcurrent" label="Current Password" value={pwForm.currentPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))} />
          <PasswordInput id="pwnew" label="New Password" value={pwForm.newPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))} />
          <PasswordInput id="pwconfirm" label="Confirm New Password" value={pwForm.confirmPassword}
            onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))} />
          <button type="submit" className="btn btn-primary btn-full" disabled={saving}>Change Password</button>
        </form>
      </div>
    </div>
  );
}
