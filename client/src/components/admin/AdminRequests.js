import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminRequests, reviewRequest } from '../../api/admin';
import { showToast } from '../common/Toast';

export default function AdminRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: '', flagged: '' });

  useEffect(() => { load(); }, [filters]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminRequests(filters.flagged ? { flagged: 'true' } : { status: filters.status || undefined });
      setRequests(res.data.requests);
    } catch { showToast('Failed to load', 'error'); }
    finally { setLoading(false); }
  };

  const handleReview = async (id, isFake) => {
    try {
      await reviewRequest(id, { isFake });
      showToast(isFake ? 'Confirmed as fake' : 'Cleared as legitimate', 'success');
      load();
    } catch { showToast('Error', 'error'); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Blood Requests</h1>
        <p className="page-subtitle">Review and manage all blood requests</p>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <select className="form-input form-select" style={{ width: 160 }} value={filters.status}
          onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, flagged: '' }))}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="fulfilled">Fulfilled</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </select>
        <button
          onClick={() => setFilters((p) => ({ ...p, flagged: p.flagged ? '' : 'true', status: '' }))}
          className={`btn ${filters.flagged ? 'btn-primary' : 'btn-secondary'} btn-sm`}
        >
          🚩 {filters.flagged ? 'Show All' : 'Flagged Only'}
        </button>
      </div>

      {loading ? (
        <div className="loader-container"><div className="spinner" /></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {requests.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>No requests found.</div>
          )}
          {requests.map((r) => (
            <div key={r._id} className="card card-compact" style={{ border: r.isFlaggedFake && !r.adminReviewed ? '2px solid #fca5a5' : '1px solid var(--gray-200)' }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div className="blood-badge">{r.bloodGroup}</div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{r.hospitalName}</span>
                    {r.isFlaggedFake && <span style={{ fontSize: 12, fontWeight: 700, color: '#991b1b', background: '#fee2e2', padding: '2px 8px', borderRadius: 6 }}>🚩 FLAGGED</span>}
                    {r.adminReviewed && <span style={{ fontSize: 11, color: 'var(--gray-400)' }}>✓ Reviewed</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                    By: {r.requester?.name} ({r.requester?.email}) · {r.unitsRequired} units · {new Date(r.createdAt).toLocaleDateString()}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                    {r.donorsNotified?.length || 0} notified · {r.donorResponses?.length || 0} responses
                  </div>
                  {r.flaggedBy?.length > 0 && (
                    <div style={{ fontSize: 12, color: '#92400e', marginTop: 4 }}>
                      Flags: {r.flaggedBy.length} · "{r.flaggedBy[0]?.reason}"
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`urgency-tag urgency-${r.urgencyLevel}`}>{r.urgencyLevel}</span>
                  <span style={{
                    padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                    background: r.status === 'active' ? '#dcfce7' : 'var(--gray-100)',
                    color: r.status === 'active' ? '#166534' : 'var(--gray-600)',
                  }}>{r.status}</span>
                  <Link to={`/requests/${r._id}`} className="btn btn-secondary btn-sm">View</Link>
                  {r.isFlaggedFake && !r.adminReviewed && (
                    <>
                      <button onClick={() => handleReview(r._id, true)} className="btn btn-sm" style={{ background: '#fee2e2', color: '#991b1b', border: 'none' }}>Confirm Fake</button>
                      <button onClick={() => handleReview(r._id, false)} className="btn btn-success btn-sm">Clear</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
