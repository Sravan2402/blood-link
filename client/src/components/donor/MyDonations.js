import React, { useState, useEffect } from 'react';
import { getMyHistory } from '../../api/requests';

export default function MyDonations() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMyHistory()
      .then((res) => setRequests(res.data.requests))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">My Donations</h1>
        <p className="page-subtitle">Your donation history and responses</p>
      </div>

      {loading ? (
        <div className="loader-container"><div className="spinner" /></div>
      ) : requests.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--gray-400)' }}>
          <div style={{ fontSize: 48 }} aria-hidden="true">💉</div>
          <p style={{ marginTop: 12 }}>No donations yet. Accept a nearby request to get started!</p>
        </div>
      ) : (
        <div className="card">
          {requests.map((r, i) => {
            const myResponse = r.donorResponses?.find((d) => d.status === 'donated');
            return (
              <div key={r._id} style={{
                display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0',
                borderBottom: i < requests.length - 1 ? '1px solid var(--gray-100)' : 'none',
              }}>
                <div className="blood-badge">{r.bloodGroup}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{r.hospitalName}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>{r.hospitalAddress}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 2 }}>
                    {new Date(r.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <span style={{
                  padding: '4px 12px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 600,
                  background: r.status === 'fulfilled' ? '#dcfce7' : 'var(--gray-100)',
                  color: r.status === 'fulfilled' ? '#166534' : 'var(--gray-600)',
                }}>
                  {r.status}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
