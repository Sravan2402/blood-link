import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminDashboard } from '../../api/admin';
import StatCard from '../common/StatCard';

export default function AdminHome() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminDashboard()
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loader-container"><div className="spinner" /></div>;
  if (!data) return <p>Failed to load dashboard.</p>;

  const { stats, recentRequests, topDonors } = data;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Admin Dashboard</h1>
        <p className="page-subtitle">System overview and management</p>
      </div>

      <div className="grid-4" style={{ marginBottom: 24 }}>
        <StatCard icon="👥" label="Total Users" value={stats.totalUsers} color="var(--blue-600)" />
        <StatCard icon="💉" label="Total Donors" value={stats.totalDonors} color="var(--red-600)" />
        <StatCard icon="🩸" label="Active Requests" value={stats.activeRequests} color="var(--green-600)" />
        <StatCard icon="🩺" label="Pending Verifications" value={stats.pendingVerifications || 0} color="#7c3aed" />
      </div>

      {stats.pendingVerifications > 0 && (
        <div style={{ background: '#ede9fe', border: '1px solid #c4b5fd', borderRadius: 12, padding: '16px 20px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>🩺</span>
          <div>
            <div style={{ fontWeight: 700, color: '#5b21b6' }}>{stats.pendingVerifications} Donor(s) Awaiting Eligibility Review</div>
            <div style={{ fontSize: 13, color: '#6d28d9' }}>Review questionnaires and approve or defer donors.</div>
          </div>
          <Link to="/admin/verification" className="btn btn-sm" style={{ marginLeft: 'auto', background: '#7c3aed', color: 'white' }}>Review</Link>
        </div>
      )}

      {stats.flaggedRequests > 0 && (
        <div style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: 12, padding: '16px 20px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>🚩</span>
          <div>
            <div style={{ fontWeight: 700, color: '#991b1b' }}>{stats.flaggedRequests} Flagged Request(s) Need Review</div>
            <div style={{ fontSize: 13, color: '#b91c1c' }}>Review them to take action.</div>
          </div>
          <Link to="/admin/requests?flagged=true" className="btn btn-sm" style={{ marginLeft: 'auto', background: '#dc2626', color: 'white' }}>Review</Link>
        </div>
      )}

      <div className="grid-2">
        {/* Blood group stats */}
        <div className="card">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Donor Blood Group Distribution</h2>
          {stats.bloodGroupStats.map((bg) => (
            <div key={bg._id} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
              <div className="blood-badge blood-badge-sm">{bg._id}</div>
              <div style={{ flex: 1 }}>
                <div style={{ height: 8, background: 'var(--gray-100)', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 4, background: 'var(--red-600)',
                    width: `${Math.min(100, (bg.count / (stats.totalDonors || 1)) * 100)}%`,
                    transition: 'width 0.5s ease',
                  }} />
                </div>
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-600)', minWidth: 32, textAlign: 'right' }}>{bg.count}</span>
            </div>
          ))}
        </div>

        {/* Top donors */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <h2 style={{ fontSize: 15, fontWeight: 700 }}>Top Donors</h2>
            <Link to="/leaderboard" style={{ fontSize: 12, color: 'var(--red-600)', fontWeight: 600, textDecoration: 'none' }}>Leaderboard →</Link>
          </div>
          {topDonors.map((d, i) => (
            <div key={d._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: i < topDonors.length - 1 ? '1px solid var(--gray-100)' : 'none' }}>
              <div style={{ width: 24, fontWeight: 700, color: 'var(--gray-400)', fontSize: 13 }}>#{i + 1}</div>
              <div className="blood-badge blood-badge-sm">{d.bloodGroup}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{d.name}</div>
              </div>
              <div style={{ fontWeight: 700, color: 'var(--red-600)' }}>{d.totalDonations}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent requests */}
      <div className="card" style={{ marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700 }}>Recent Blood Requests</h2>
          <Link to="/admin/requests" style={{ fontSize: 12, color: 'var(--red-600)', fontWeight: 600, textDecoration: 'none' }}>View All →</Link>
        </div>
        {recentRequests.map((r, i) => (
          <div key={r._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < recentRequests.length - 1 ? '1px solid var(--gray-100)' : 'none' }}>
            <div className="blood-badge blood-badge-sm">{r.bloodGroup}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{r.hospitalName}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>{r.requester?.name} · {new Date(r.createdAt).toLocaleDateString()}</div>
            </div>
            <span className={`urgency-tag urgency-${r.urgencyLevel}`}>{r.urgencyLevel}</span>
            <span style={{ fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: r.status === 'active' ? '#dcfce7' : 'var(--gray-100)', color: r.status === 'active' ? '#166534' : 'var(--gray-600)' }}>
              {r.status}
            </span>
            {r.isFlaggedFake && <span style={{ fontSize: 12, color: '#991b1b', fontWeight: 700 }}>🚩 Flagged</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
