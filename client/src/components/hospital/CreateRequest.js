import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createRequest } from '../../api/requests';
import { useAuth } from '../../context/AuthContext';
import { showToast } from '../common/Toast';
import BloodGroupSelector from '../common/BloodGroupSelector';
import useGeolocation from '../../hooks/useGeolocation';

export default function CreateRequest() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { getLocation, locating } = useGeolocation();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [detectedAddress, setDetectedAddress] = useState('');

  const [form, setForm] = useState({
    bloodGroup: '',
    unitsRequired: 1,
    urgencyLevel: 'normal',
    patientName: '',
    patientCondition: '',
    hospitalName: user?.hospitalName || user?.name || '',
    hospitalAddress: user?.hospitalAddress || '',
    latitude: user?.location?.coordinates?.[1] || '',
    longitude: user?.location?.coordinates?.[0] || '',
    searchRadius: 10,
    contactPhone: user?.phone || '',
  });

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  // Auto-detect location on mount
  useEffect(() => {
    const alreadyHasCoords =
      user?.location?.coordinates &&
      user.location.coordinates[0] !== 0;

    if (alreadyHasCoords) {
      // Use saved location
      setDetectedAddress(user.location.address || user.location.city || '');
    } else {
      // Auto-detect
      autoDetect(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const autoDetect = async (silent = false) => {
    try {
      const loc = await getLocation();
      setForm((p) => ({
        ...p,
        latitude: loc.latitude,
        longitude: loc.longitude,
        // Auto-fill hospital address if empty
        hospitalAddress: p.hospitalAddress || loc.address || '',
      }));
      setDetectedAddress(loc.address || loc.city || '');
      if (!silent) showToast(`📍 Location detected: ${loc.city || 'your location'}`, 'success');
    } catch (err) {
      if (!silent) showToast(err.message, 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.bloodGroup) { showToast('Please select blood group', 'error'); return; }
    if (!form.latitude || !form.longitude) { showToast('Please provide location', 'error'); return; }

    setLoading(true);
    try {
      const res = await createRequest(form);
      setResult(res.data);
      showToast(`Request created! ${res.data.donorsNotified} donors notified via SMS.`, 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create request', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div>
        <div style={{ textAlign: 'center', padding: '48px 24px' }}>
          <div style={{ fontSize: 72, marginBottom: 16 }} aria-hidden="true">✅</div>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: 'var(--green-600)', marginBottom: 8 }}>
            Request Created!
          </h2>
          <p style={{ color: 'var(--gray-600)', marginBottom: 8 }}>
            <strong>{result.donorsNotified}</strong> compatible donors within{' '}
            {form.searchRadius} km have been notified via SMS.
          </p>
          <p style={{ fontSize: 13, color: 'var(--gray-400)', marginBottom: 32 }}>
            You will receive live status updates as donors respond.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate(`/requests/${result.request._id}`)}
              className="btn btn-primary"
            >
              View Request Status
            </button>
            <button onClick={() => setResult(null)} className="btn btn-secondary">
              Create Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Create Emergency Request</h1>
        <p className="page-subtitle">Notify compatible nearby donors via SMS instantly</p>
      </div>

      <div style={{ maxWidth: 600 }}>
        <form onSubmit={handleSubmit} className="card" noValidate>

          <BloodGroupSelector
            value={form.bloodGroup}
            onChange={(bg) => setForm((p) => ({ ...p, bloodGroup: bg }))}
            label="Required Blood Group"
            required
          />

          {/* Urgency level */}
          <div className="form-group">
            <label className="form-label">
              Urgency Level <span style={{ color: 'var(--red-600)' }}>*</span>
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              {[
                { val: 'normal', label: 'Normal', icon: '📢', color: '#6b7280', bg: 'var(--gray-100)' },
                { val: 'high', label: 'High', icon: '⚠️', color: '#92400e', bg: '#fef3c7' },
                { val: 'emergency', label: 'Emergency', icon: '🚨', color: '#991b1b', bg: '#fee2e2' },
              ].map((u) => (
                <button
                  key={u.val}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, urgencyLevel: u.val }))}
                  style={{
                    flex: 1, padding: '10px 8px',
                    border: `2px solid ${form.urgencyLevel === u.val ? u.color : 'var(--gray-200)'}`,
                    borderRadius: 10, cursor: 'pointer',
                    background: form.urgencyLevel === u.val ? u.bg : 'var(--white)',
                    color: form.urgencyLevel === u.val ? u.color : 'var(--gray-500)',
                    fontWeight: 700, fontSize: 13, transition: 'all 0.15s',
                  }}
                >
                  <div style={{ fontSize: 20 }}>{u.icon}</div>
                  <div style={{ marginTop: 4 }}>{u.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="units">
                Units Required <span style={{ color: 'var(--red-600)' }}>*</span>
              </label>
              <input id="units" name="unitsRequired" type="number" className="form-input"
                value={form.unitsRequired} onChange={handleChange} min="1" max="10" required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="radius">Search Radius (km)</label>
              <select id="radius" name="searchRadius" className="form-input form-select"
                value={form.searchRadius} onChange={handleChange}>
                {[5, 10, 20, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="hospital">
              Hospital Name <span style={{ color: 'var(--red-600)' }}>*</span>
            </label>
            <input id="hospital" name="hospitalName" className="form-input"
              value={form.hospitalName} onChange={handleChange}
              placeholder="City General Hospital" required />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="address">
              Hospital Address <span style={{ color: 'var(--red-600)' }}>*</span>
            </label>
            <input id="address" name="hospitalAddress" className="form-input"
              value={form.hospitalAddress} onChange={handleChange}
              placeholder="123 Main St, City" required />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="patient">Patient Name (optional)</label>
            <input id="patient" name="patientName" className="form-input"
              value={form.patientName} onChange={handleChange} placeholder="Patient name" />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="condition">Patient Condition (optional)</label>
            <textarea id="condition" name="patientCondition" className="form-input"
              value={form.patientCondition} onChange={handleChange}
              placeholder="Emergency surgery — immediate need"
              rows="2" style={{ resize: 'vertical' }} />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="contact">
              Contact Phone <span style={{ color: 'var(--red-600)' }}>*</span>
            </label>
            <input id="contact" name="contactPhone" type="tel" className="form-input"
              value={form.contactPhone} onChange={handleChange}
              placeholder="+91 9876543210" required />
          </div>

          {/* Location — auto-detected, address display only */}
          <div className="form-group">
            <label className="form-label">
              Hospital Location <span style={{ color: 'var(--red-600)' }}>*</span>
            </label>

            {locating && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#dbeafe', borderRadius: 8, padding: '10px 12px', marginBottom: 10, fontSize: 13, color: '#1e40af' }}>
                <div style={{ width: 14, height: 14, border: '2px solid #93c5fd', borderTop: '2px solid #1e40af', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
                Detecting your location…
              </div>
            )}

            {/* Address display box */}
            <div style={{ background: 'var(--gray-50)', border: `1.5px solid ${form.latitude ? 'var(--green-500)' : 'var(--gray-200)'}`, borderRadius: 10, padding: '12px 14px', marginBottom: 10, minHeight: 56, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18 }}>📍</span>
              <div style={{ flex: 1 }}>
                {detectedAddress ? (
                  <div style={{ fontSize: 13, color: 'var(--gray-700)', lineHeight: 1.5 }}>{detectedAddress}</div>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--gray-400)', fontStyle: 'italic' }}>
                    {locating ? 'Detecting…' : 'No location detected yet. Click button below.'}
                  </div>
                )}
              </div>
              {form.latitude && <span style={{ color: 'var(--green-600)', fontSize: 18 }}>✅</span>}
            </div>

            <button
              type="button"
              onClick={() => autoDetect(false)}
              className="btn btn-secondary btn-full"
              disabled={locating}
              aria-busy={locating}
            >
              {locating ? '⏳ Detecting location…' : '📍 Use My Current Location'}
            </button>
          </div>

          <button
            type="submit"
            className="btn btn-danger btn-full btn-lg"
            disabled={loading}
            aria-busy={loading}
            style={{ marginTop: 8 }}
          >
            {loading ? (
              <>
                <div style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.4)', borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                Sending SMS Alerts…
              </>
            ) : (
              '🆘 Find Donors Now & Send SMS Alerts'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
