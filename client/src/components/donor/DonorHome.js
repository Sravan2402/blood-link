import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { updateAvailability } from '../../api/auth';
import { getNearbyRequests } from '../../api/requests';
import { getMyEligibility } from '../../api/eligibility';
import { showToast } from '../common/Toast';
import StatCard from '../common/StatCard';
import useGeolocation from '../../hooks/useGeolocation';

export default function DonorHome() {
  const { user, refreshUser } = useAuth();
  const { getLocation } = useGeolocation();
  const [requests, setRequests] = useState([]);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [liveCoords, setLiveCoords] = useState(null);
  const [eligibility, setEligibility] = useState(null);

  useEffect(() => {
    // Get live location for nearby requests display
    const savedCoords = user?.location?.coordinates;
    const hasSaved = savedCoords && savedCoords[0] !== 0;

    if (hasSaved) {
      fetchNearby(savedCoords[1], savedCoords[0]);
    } else {
      // Try live GPS
      getLocation()
        .then((loc) => {
          setLiveCoords(loc);
          fetchNearby(loc.latitude, loc.longitude);
        })
        .catch(() => {}); // silent — show empty state
    }

    // Load eligibility status
    getMyEligibility()
      .then((res) => setEligibility(res.data.eligibility))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchNearby = (lat, lng) => {
    getNearbyRequests({ latitude: lat, longitude: lng, radius: 20 })
      .then((res) => setRequests(res.data.requests))
      .catch(() => {});
  };

  const toggleAvailability = async () => {
    setLoadingAvail(true);
    try {
      await updateAvailability({ isAvailable: !user.isAvailable });
      await refreshUser();
      showToast(
        !user.isAvailable ? 'You are now available for donations!' : 'You are now marked unavailable.',
        'success'
      );
    } catch {
      showToast('Failed to update availability', 'error');
    } finally {
      setLoadingAvail(false);
    }
  };

  const urgencyColor = { normal: 'var(--gray-100)', high: '#fef3c7', emergency: '#fee2e2' };
  const urgencyText = { normal: 'var(--gray-600)', high: '#92400e', emergency: '#991b1b' };

  // Eligibility banner config
  const eligBanner = {
    PENDING_SCREENING:      { bg: '#fef3c7', border: '#fcd34d', color: '#92400e', icon: '📋', msg: 'Complete your eligibility screening to be matched with emergency requests.', action: 'Start Screening →', link: '/donor/eligibility' },
    PENDING_MEDICAL_REVIEW: { bg: '#dbeafe', border: '#93c5fd', color: '#1e40af', icon: '🩺', msg: 'Your questionnaire is pending blood-bank medical review.', action: null },
    PRELIMINARILY_ELIGIBLE: { bg: '#fef3c7', border: '#fcd34d', color: '#92400e', icon: '⏳', msg: 'Preliminary check passed. Awaiting final blood-bank verification.', action: null },
    TEMPORARILY_DEFERRED:   { bg: '#fee2e2', border: '#fecaca', color: '#991b1b', icon: '⏸️', msg: `You are temporarily deferred from donation${eligibility?.deferredUntil ? ` until ${new Date(eligibility.deferredUntil).toLocaleDateString()}` : ''}.`, action: null },
    PERMANENTLY_DEFERRED:   { bg: '#fecaca', border: '#f87171', color: '#7f1d1d', icon: '⛔', msg: 'You are permanently deferred from donation. Contact the blood bank for information.', action: null },
    MEDICALLY_VERIFIED:     { bg: '#dcfce7', border: '#86efac', color: '#166534', icon: '✅', msg: 'Your eligibility is medically verified. You are an active eligible donor.', action: null },
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Hi {user?.name?.split(' ')[0]} 👋</h1>
        <p className="page-subtitle">
          {user?.isAvailable ? '✅ You are available to donate' : '⏸️ You are currently unavailable'}
          {user?.bloodGroup && ` · Blood Group: ${user.bloodGroup}`}
        </p>
      </div>

      {/* Eligibility status banner */}
      {eligibility && (() => {
        const b = eligBanner[eligibility.status];
        if (!b) return null;
        return (
          <div style={{ background: b.bg, border: `1px solid ${b.border}`, borderRadius: 12, padding: '14px 18px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 22 }}>{b.icon}</span>
            <div style={{ flex: 1, fontSize: 14, color: b.color, fontWeight: 600 }}>{b.msg}</div>
            {b.action && (
              <Link to={b.link} className="btn btn-sm" style={{ background: b.color, color: 'white', flexShrink: 0 }}>{b.action}</Link>
            )}
          </div>
        );
      })()}

      {/* Stats */}
      <div className="grid-4" style={{ marginBottom: 24 }}>
        <StatCard icon="💉" label="Total Donations" value={user?.totalDonations || 0} color="var(--red-600)" />
        <StatCard icon="🏅" label="Badges Earned" value={user?.badges?.length || 0} color="#f59e0b" />
        <StatCard icon="⭐" label="Points" value={user?.points || 0} color="#7c3aed" />
        <StatCard icon="🩸" label="Donor ID" value={user?.donorId ? user.donorId.slice(0, 8) + '…' : '—'} color="#0891b2" />
      </div>

      {/* Availability toggle */}
      <div className="card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>Donation Availability</div>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 2 }}>
            {user?.isAvailable
              ? 'You will receive SMS alerts for nearby blood requests'
              : 'You will not receive new blood request alerts'}
          </div>
          {user?.lastDonationDate && (
            <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 4 }}>
              Last donation: {new Date(user.lastDonationDate).toLocaleDateString()}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className={`status-dot ${user?.isAvailable ? 'status-available' : 'status-unavailable'}`} style={{ width: 12, height: 12 }} />
          <button
            onClick={toggleAvailability}
            className={`btn ${user?.isAvailable ? 'btn-secondary' : 'btn-success'}`}
            disabled={loadingAvail}
          >
            {loadingAvail ? '...' : user?.isAvailable ? 'Mark Unavailable' : 'Mark Available'}
          </button>
        </div>
      </div>

      {/* Badges */}
      {user?.badges?.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>🏆 Your Achievements</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {user.badges.map((badge) => (
              <span key={badge} style={{
                padding: '8px 16px', borderRadius: 'var(--radius-full)',
                background: 'var(--red-50)', color: 'var(--red-700)',
                fontSize: 13, fontWeight: 700, border: '1px solid var(--red-200)',
              }}>
                🏅 {badge}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Quick Actions</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/donor/requests" className="btn btn-primary">🩸 View Nearby Requests</Link>
          <Link to="/donor/passport" className="btn btn-secondary">🪪 Blood Passport</Link>
          <Link to="/leaderboard" className="btn btn-secondary">🏆 Leaderboard</Link>
          <Link to="/donor/donations" className="btn btn-secondary">📋 Donation History</Link>
        </div>
      </div>

      {/* Nearby active requests preview */}
      {requests.length > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>🩸 {requests.length} Blood Request{requests.length !== 1 ? 's' : ''} Nearby</h2>
            <Link to="/donor/requests" style={{ fontSize: 13, color: 'var(--red-600)', fontWeight: 600, textDecoration: 'none' }}>
              View All →
            </Link>
          </div>
          {requests.slice(0, 3).map((r) => (
            <div key={r._id} style={{
              display: 'flex', alignItems: 'center', gap: 14,
              padding: '12px', borderRadius: 10, marginBottom: 10,
              background: urgencyColor[r.urgencyLevel] || 'var(--gray-50)',
              border: `1px solid ${r.urgencyLevel === 'emergency' ? '#fecaca' : 'transparent'}`,
            }}>
              <div className="blood-badge">{r.bloodGroup}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{r.hospitalName}</div>
                <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>{r.hospitalAddress}</div>
                <span style={{ fontSize: 11, fontWeight: 700, color: urgencyText[r.urgencyLevel], textTransform: 'uppercase' }}>
                  {r.urgencyLevel === 'emergency' ? '🚨 ' : ''}{r.urgencyLevel}
                </span>
              </div>
              <Link to={`/requests/${r._id}`} className="btn btn-primary btn-sm">Help</Link>
            </div>
          ))}
        </div>
      )}

      {requests.length === 0 && !liveCoords && !user?.location?.coordinates?.[0] && (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>
          <div style={{ fontSize: 40 }} aria-hidden="true">📍</div>
          <p style={{ marginTop: 12 }}>Allow location access to see nearby blood requests</p>
          <Link to="/donor/requests" className="btn btn-primary" style={{ marginTop: 16 }}>
            View Requests
          </Link>
        </div>
      )}
    </div>
  );
}
