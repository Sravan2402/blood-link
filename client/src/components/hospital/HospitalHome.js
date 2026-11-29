import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getRequests } from '../../api/requests';
import { searchDonors } from '../../api/donors';
import StatCard from '../common/StatCard';

export default function HospitalHome() {
  const { user } = useAuth();
  const [activeRequests, setActiveRequests] = useState([]);
  const [nearbyDonors, setNearbyDonors] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getRequests({ status: 'active' }),
      searchDonors({ available: true, limit: 1 }),
    ]).then(([reqRes, donorRes]) => {
      setActiveRequests(reqRes.data.requests);
      setNearbyDonors(donorRes.data.pagination?.total || 0);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const accepted = activeRequests.reduce((sum, r) => sum + (r.donorResponses?.filter((d) => d.status === 'accepted').length || 0), 0);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Hi {user?.hospitalName || user?.name} 🏥</h1>
        <p className="page-subtitle">Hospital Dashboard · Manage blood requests and find donors</p>
      </div>

      <div className="grid-4" style={{ marginBottom: 24 }}>
        <StatCard icon="🩸" label="Active Requests" value={activeRequests.length} color="var(--red-600)" />
        <StatCard icon="✅" label="Donors Responded" value={accepted} color="var(--green-600)" />
        <StatCard icon="👥" label="Available Donors" value={nearbyDonors} color="var(--blue-600)" />
        <StatCard icon="📊" label="Total Requests" value={activeRequests.length} color="#7c3aed" />
      </div>

      {/* Quick actions */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Quick Actions</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/hospital/create" className="btn btn-primary">🆘 Create Emergency Request</Link>
          <Link to="/hospital/donors" className="btn btn-secondary">🔍 Find Donors</Link>
          <Link to="/hospital/requests" className="btn btn-secondary">📋 View My Requests</Link>
        </div>
      </div>

      {/* Recent requests */}
      {activeRequests.length > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>Recent Active Requests</h2>
            <Link to="/hospital/requests" style={{ fontSize: 13, color: 'var(--red-600)', fontWeight: 600, textDecoration: 'none' }}>View All →</Link>
          </div>
          {activeRequests.slice(0, 5).map((r) => (
            <div key={r._id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--gray-100)' }}>
              <div className="blood-badge blood-badge-sm">{r.bloodGroup}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{r.hospitalName}</div>
                <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                  {r.unitsRequired} units · {r.urgencyLevel} · {r.donorResponses?.filter((d) => d.status === 'accepted').length || 0} accepted
                </div>
              </div>
              <span className={`urgency-tag urgency-${r.urgencyLevel}`}>{r.urgencyLevel}</span>
              <Link to={`/requests/${r._id}`} className="btn btn-secondary btn-sm">View</Link>
            </div>
          ))}
        </div>
      )}

      {activeRequests.length === 0 && !loading && (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--gray-400)' }}>
          <div style={{ fontSize: 48 }} aria-hidden="true">🏥</div>
          <p style={{ marginTop: 12 }}>No active requests. Create one when blood is needed.</p>
          <Link to="/hospital/create" className="btn btn-primary" style={{ marginTop: 16 }}>Create Request</Link>
        </div>
      )}
    </div>
  );
}
