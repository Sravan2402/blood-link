import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { getNearbyRequests } from '../../api/requests';
import { showToast } from '../common/Toast';
import useGeolocation from '../../hooks/useGeolocation';

export default function NearbyRequests() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { getLocation, locating } = useGeolocation();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [radius, setRadius] = useState(20);
  const [filterUrgency, setFilterUrgency] = useState('');
  const [coords, setCoords] = useState({
    lat: user?.location?.coordinates?.[1] || null,
    lng: user?.location?.coordinates?.[0] || null,
  });

  const loadRequests = useCallback(async (lat, lng, rad = radius) => {
    if (!lat || !lng) return;
    setLoading(true);
    try {
      const res = await getNearbyRequests({ latitude: lat, longitude: lng, radius: rad });
      setRequests(res.data.requests);
    } catch {
      showToast('Could not load nearby requests', 'error');
    } finally {
      setLoading(false);
    }
  }, [radius]);

  // Initial location + load
  useEffect(() => {
    const savedLat = user?.location?.coordinates?.[1];
    const savedLng = user?.location?.coordinates?.[0];

    if (savedLat && savedLat !== 0) {
      setCoords({ lat: savedLat, lng: savedLng });
      loadRequests(savedLat, savedLng);
    } else {
      // Auto-detect
      getLocation()
        .then((loc) => {
          setCoords({ lat: loc.latitude, lng: loc.longitude });
          loadRequests(loc.latitude, loc.longitude);
        })
        .catch(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload when radius changes
  useEffect(() => {
    if (coords.lat && coords.lng) loadRequests(coords.lat, coords.lng, radius);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius]);

  // Socket.IO — live push when a new request is created for this donor
  useEffect(() => {
    if (!socket) return;

    const handleNewRequest = (data) => {
      showToast(`🩸 New ${data.urgencyLevel} blood request nearby — ${data.bloodGroup} needed at ${data.hospitalName}`, 'info');
      // Refresh the list immediately
      if (coords.lat && coords.lng) loadRequests(coords.lat, coords.lng);
    };

    socket.on('newBloodRequest', handleNewRequest);
    return () => socket.off('newBloodRequest', handleNewRequest);
  }, [socket, coords, loadRequests]);

  const handleRefreshLocation = async () => {
    try {
      const loc = await getLocation();
      setCoords({ lat: loc.latitude, lng: loc.longitude });
      await loadRequests(loc.latitude, loc.longitude);
      showToast(`📍 Location updated`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filtered = filterUrgency
    ? requests.filter((r) => r.urgencyLevel === filterUrgency)
    : requests;

  const urgencyBg = { normal: 'var(--white)', high: '#fffbeb', emergency: '#fff1f2' };
  const urgencyBorder = { normal: 'var(--gray-200)', high: '#fcd34d', emergency: '#fca5a5' };
  const urgencyTextColor = { normal: 'var(--gray-600)', high: '#92400e', emergency: '#991b1b' };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Nearby Blood Requests</h1>
          <p className="page-subtitle">
            Active requests within {radius} km
            {coords.lat && <span style={{ color: 'var(--green-600)', fontWeight: 600 }}> · Location active</span>}
          </p>
        </div>
        <button onClick={handleRefreshLocation} className="btn btn-secondary btn-sm" disabled={locating} aria-busy={locating}>
          {locating ? '⏳ Detecting…' : '📍 Refresh Location'}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20, alignItems: 'center' }}>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginRight: 8 }}>Radius:</label>
          <select value={radius} onChange={(e) => setRadius(Number(e.target.value))}
            className="form-input form-select" style={{ width: 100 }}>
            {[5, 10, 20, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, marginRight: 8 }}>Urgency:</label>
          <select value={filterUrgency} onChange={(e) => setFilterUrgency(e.target.value)}
            className="form-input form-select" style={{ width: 150 }}>
            <option value="">All Urgency</option>
            <option value="emergency">🚨 Emergency</option>
            <option value="high">⚠️ High</option>
            <option value="normal">Normal</option>
          </select>
        </div>
        <button onClick={() => coords.lat && loadRequests(coords.lat, coords.lng)} className="btn btn-secondary btn-sm">
          🔄 Refresh
        </button>
      </div>

      {loading || locating ? (
        <div className="loader-container">
          <div>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <p style={{ textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>
              {locating ? 'Detecting your location…' : 'Loading nearby requests…'}
            </p>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--gray-400)' }}>
          <div style={{ fontSize: 48 }} aria-hidden="true">🩸</div>
          <p style={{ marginTop: 12, fontSize: 15 }}>
            {!coords.lat
              ? 'Could not detect your location. Please allow location access.'
              : 'No active blood requests in your area right now. You\'ll be notified when one arrives!'}
          </p>
          {!coords.lat && (
            <button onClick={handleRefreshLocation} className="btn btn-primary" style={{ marginTop: 16 }}>
              📍 Detect Location
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 4 }}>
            {filtered.length} request{filtered.length !== 1 ? 's' : ''} found
          </p>
          {filtered.map((r) => (
            <div key={r._id} style={{
              background: urgencyBg[r.urgencyLevel],
              border: `1px solid ${urgencyBorder[r.urgencyLevel]}`,
              borderRadius: 14, padding: '16px 18px',
              display: 'flex', gap: 16, alignItems: 'center',
              boxShadow: r.urgencyLevel === 'emergency' ? '0 0 0 2px #fca5a5' : 'var(--shadow-sm)',
            }}>
              {/* Blood group badge */}
              <div className="blood-badge blood-badge-lg" style={{ flexShrink: 0 }}>{r.bloodGroup}</div>

              <div style={{ flex: 1, minWidth: 0 }}>
                {/* Urgency + hospital */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{r.hospitalName}</span>
                  <span style={{
                    padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                    background: urgencyBg[r.urgencyLevel], color: urgencyTextColor[r.urgencyLevel],
                    border: `1px solid ${urgencyBorder[r.urgencyLevel]}`,
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                  }}>
                    {r.urgencyLevel === 'emergency' ? '🚨 ' : r.urgencyLevel === 'high' ? '⚠️ ' : ''}
                    {r.urgencyLevel}
                  </span>
                </div>

                {/* Address */}
                <div style={{ fontSize: 13, color: 'var(--gray-600)', marginBottom: 6 }}>
                  📍 {r.hospitalAddress}
                </div>

                {/* Meta */}
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                    🩸 <strong>{r.unitsRequired}</strong> unit{r.unitsRequired !== 1 ? 's' : ''} needed
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                    ✅ {r.donorResponses?.filter((d) => d.status === 'accepted' || d.status === 'donated').length || 0} responding
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>
                    🕐 {new Date(r.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <Link to={`/requests/${r._id}`} className="btn btn-primary btn-sm" style={{ flexShrink: 0 }}>
                Help →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
