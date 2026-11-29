import React, { useState, useEffect } from 'react';
import { searchDonors } from '../../api/donors';
import { Link } from 'react-router-dom';
import BloodGroupSelector from '../common/BloodGroupSelector';
import { showToast } from '../common/Toast';
import useGeolocation from '../../hooks/useGeolocation';

export default function FindDonors() {
  const { getLocation, locating } = useGeolocation();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [form, setForm] = useState({
    bloodGroup: '', latitude: '', longitude: '', locationAddress: '',
    radius: 10, compatible: true, available: true,
  });

  // Auto-detect location on mount
  useEffect(() => {
    autoDetect(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const autoDetect = async (silent = false) => {
    try {
      const loc = await getLocation();
      setForm((p) => ({ ...p, latitude: loc.latitude, longitude: loc.longitude, locationAddress: loc.address || loc.city || '' }));
      if (!silent) showToast(`📍 Location: ${loc.city || 'detected'}`, 'success');
    } catch (err) {
      if (!silent) showToast(err.message, 'error');
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSearched(true);
    try {
      const params = {};
      if (form.bloodGroup) params.bloodGroup = form.bloodGroup;
      if (form.latitude && form.longitude) { params.latitude = form.latitude; params.longitude = form.longitude; params.radius = form.radius; }
      if (form.available) params.available = 'true';
      params.compatible = String(form.compatible);
      const res = await searchDonors(params);
      setResults(res.data.donors);
    } catch {
      showToast('Search failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Find Donors</h1>
        <p className="page-subtitle">Search for compatible blood donors in your area</p>
      </div>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {/* Search panel */}
        <div className="card" style={{ width: 280, flexShrink: 0 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Search Filters</h2>
          <form onSubmit={handleSearch}>
            <BloodGroupSelector value={form.bloodGroup} onChange={(bg) => setForm((p) => ({ ...p, bloodGroup: bg }))} label="Blood Group" />

            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14 }}>
                <input type="checkbox" checked={form.compatible} onChange={(e) => setForm((p) => ({ ...p, compatible: e.target.checked }))} />
                Include compatible groups
              </label>
            </div>
            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14 }}>
                <input type="checkbox" checked={form.available} onChange={(e) => setForm((p) => ({ ...p, available: e.target.checked }))} />
                Available donors only
              </label>
            </div>

            {/* Location display — address only */}
            <div className="form-group">
              <label className="form-label">Search Location</label>
              <div style={{ background: 'var(--gray-50)', border: `1.5px solid ${form.latitude ? 'var(--green-500)' : 'var(--gray-200)'}`, borderRadius: 8, padding: '10px 12px', fontSize: 12, color: 'var(--gray-600)', minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span>📍</span>
                <span style={{ lineHeight: 1.4 }}>
                  {form.locationAddress || (form.latitude ? 'Location detected' : 'Not detected yet')}
                </span>
              </div>
              <button type="button" onClick={() => autoDetect(false)} className="btn btn-secondary btn-full btn-sm" disabled={locating}>
                {locating ? '⏳ Detecting…' : '📍 Use My Current Location'}
              </button>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="sradius">Radius</label>
              <select id="sradius" className="form-input form-select" value={form.radius} onChange={(e) => setForm((p) => ({ ...p, radius: e.target.value }))}>
                {[5, 10, 20, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
              {loading ? '…' : '🔍 Search'}
            </button>
          </form>
        </div>

        {/* Results */}
        <div style={{ flex: 1, minWidth: 280 }}>
          {loading ? (
            <div className="loader-container"><div className="spinner" /></div>
          ) : searched && results.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>
              <div style={{ fontSize: 40 }} aria-hidden="true">🔍</div>
              <p style={{ marginTop: 12 }}>No donors found matching your criteria.</p>
            </div>
          ) : results.length > 0 ? (
            <div className="card">
              <div style={{ fontSize: 14, color: 'var(--gray-500)', marginBottom: 16 }}>
                {results.length} donor(s) found
              </div>
              {results.map((donor, i) => (
                <div key={donor._id} style={{
                  display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0',
                  borderBottom: i < results.length - 1 ? '1px solid var(--gray-100)' : 'none',
                }}>
                  <div className="blood-badge">{donor.bloodGroup}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{donor.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                      💉 {donor.totalDonations} donations · 📍 {donor.location?.city || 'Unknown city'}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 3 }}>
                      {donor.badges?.slice(0, 2).map((b) => (
                        <span key={b} style={{ fontSize: 10, background: 'var(--red-50)', color: 'var(--red-700)', padding: '1px 6px', borderRadius: 4 }}>{b}</span>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                    <div className={`status-dot ${donor.isAvailable ? 'status-available' : 'status-unavailable'}`} style={{ width: 10, height: 10 }} />
                    <Link to={`/passport/${donor.donorId}`} className="btn btn-secondary btn-sm">Profile</Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>
              <div style={{ fontSize: 40 }} aria-hidden="true">🩸</div>
              <p style={{ marginTop: 12 }}>Use the filters to search for donors</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
