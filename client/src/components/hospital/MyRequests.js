import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getRequests, cancelRequest } from '../../api/requests';
import { showToast } from '../common/Toast';

export default function MyRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterStatus) params.status = filterStatus;
      const res = await getRequests(params);
      setRequests(res.data.requests);
    } catch {
      showToast('Could not load requests', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this request?')) return;
    try {
      await cancelRequest(id);
      showToast('Request cancelled', 'info');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Error', 'error');
    }
  };

  const urgencyBg = { normal: 'var(--white)', high: '#fef3c7', emergency: '#fee2e2' };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">My Blood Requests</h1>
          <p className="page-subtitle">Manage and track your blood requests</p>
        </div>
        <Link to="/hospital/create" className="btn btn-primary">+ Create Request</Link>
      </div>

      {/* Filter */}
      <div style={{ marginBottom: 20 }}>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="form-input form-select" style={{ width: 160 }}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="fulfilled">Fulfilled</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {loading ? (
        <div className="loader-container"><div className="spinner" /></div>
      ) : requests.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--gray-400)' }}>
          <p>No requests found.</p>
          <Link to="/hospital/create" className="btn btn-primary" style={{ marginTop: 16 }}>Create First Request</Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {requests.map((r) => {
            const acceptedCount = r.donorResponses?.filter((d) => d.status === 'accepted' || d.status === 'donated').length || 0;
            return (
              <div key={r._id} style={{
                background: urgencyBg[r.urgencyLevel], border: '1px solid var(--gray-200)',
                borderRadius: 12, padding: 16, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap',
              }}>
                <div className="blood-badge">{r.bloodGroup}</div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{r.hospitalName}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>{r.hospitalAddress}</div>
                  <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>🩸 {r.unitsFulfilled}/{r.unitsRequired} units</span>
                    <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>👥 {r.donorsNotified?.length || 0} notified</span>
                    <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>✅ {acceptedCount} accepted</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className={`urgency-tag urgency-${r.urgencyLevel}`}>{r.urgencyLevel}</span>
                  <span style={{
                    padding: '4px 12px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 600,
                    background: r.status === 'active' ? '#dcfce7' : r.status === 'fulfilled' ? '#dbeafe' : 'var(--gray-100)',
                    color: r.status === 'active' ? '#166534' : r.status === 'fulfilled' ? '#1e40af' : 'var(--gray-600)',
                  }}>
                    {r.status}
                  </span>
                  <Link to={`/requests/${r._id}`} className="btn btn-secondary btn-sm">View</Link>
                  {r.status === 'active' && (
                    <button onClick={() => handleCancel(r._id)} className="btn btn-sm" style={{ background: '#fee2e2', color: '#991b1b', border: 'none' }}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
