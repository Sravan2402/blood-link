import React, { useState, useEffect } from 'react';
import { getAdminUsers, reinstateUser, suspendUser, deleteUser } from '../../api/admin';
import { showToast } from '../common/Toast';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ role: '', suspended: '', search: '', page: 1 });

  useEffect(() => { load(); }, [filters]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminUsers(filters);
      setUsers(res.data.users);
      setPagination(res.data.pagination);
    } catch { showToast('Failed to load users', 'error'); }
    finally { setLoading(false); }
  };

  const handleReinstate = async (id, name) => {
    if (!window.confirm(`Reinstate ${name}?`)) return;
    try {
      await reinstateUser(id);
      showToast(`${name} reinstated`, 'success');
      load();
    } catch (err) { showToast(err.response?.data?.message || 'Error', 'error'); }
  };

  const handleSuspend = async (id, name) => {
    const reason = window.prompt(`Reason for suspending ${name}:`);
    if (!reason) return;
    try {
      await suspendUser(id, { reason });
      showToast(`${name} suspended`, 'success');
      load();
    } catch (err) { showToast(err.response?.data?.message || 'Error', 'error'); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Permanently delete ${name}? This cannot be undone.`)) return;
    try {
      await deleteUser(id);
      showToast(`${name} deleted`, 'success');
      load();
    } catch (err) { showToast(err.response?.data?.message || 'Error', 'error'); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">User Management</h1>
        <p className="page-subtitle">Manage all registered users</p>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <input className="form-input" placeholder="Search by name, email, phone..." style={{ maxWidth: 280 }}
          value={filters.search} onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))} />
        <select className="form-input form-select" style={{ width: 140 }} value={filters.role}
          onChange={(e) => setFilters((p) => ({ ...p, role: e.target.value, page: 1 }))}>
          <option value="">All Roles</option>
          <option value="donor">Donors</option>
          <option value="hospital">Hospitals</option>
          <option value="admin">Admins</option>
        </select>
        <select className="form-input form-select" style={{ width: 160 }} value={filters.suspended}
          onChange={(e) => setFilters((p) => ({ ...p, suspended: e.target.value, page: 1 }))}>
          <option value="">All Status</option>
          <option value="true">Suspended</option>
          <option value="false">Active</option>
        </select>
      </div>

      {loading ? (
        <div className="loader-container"><div className="spinner" /></div>
      ) : (
        <div className="card">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--gray-50)' }}>
                  {['Name', 'Email', 'Phone', 'Role', 'Blood', 'Warnings', 'Status', 'Actions'].map((h) => (
                    <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, color: 'var(--gray-600)', borderBottom: '1px solid var(--gray-200)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600 }}>{u.name}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--gray-500)' }}>{u.email}</td>
                    <td style={{ padding: '10px 12px' }}>{u.phone}</td>
                    <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>
                      {u.role === 'donor' ? '💉 ' : u.role === 'hospital' ? '🏥 ' : '👑 '}{u.role}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {u.bloodGroup ? <span className="blood-badge blood-badge-sm">{u.bloodGroup}</span> : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {u.fakeRequestWarnings > 0 ? (
                        <span style={{ color: u.fakeRequestWarnings >= 3 ? '#991b1b' : '#92400e', fontWeight: 700 }}>
                          ⚠️ {u.fakeRequestWarnings}/3
                        </span>
                      ) : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                        background: u.isSuspended ? '#fee2e2' : '#dcfce7',
                        color: u.isSuspended ? '#991b1b' : '#166534',
                      }}>
                        {u.isSuspended ? 'Suspended' : 'Active'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {u.isSuspended ? (
                          <button onClick={() => handleReinstate(u._id, u.name)} className="btn btn-success btn-sm">Reinstate</button>
                        ) : u.role !== 'admin' ? (
                          <button onClick={() => handleSuspend(u._id, u.name)} className="btn btn-sm" style={{ background: '#fee2e2', color: '#991b1b', border: 'none' }}>Suspend</button>
                        ) : null}
                        {u.role !== 'admin' && (
                          <button onClick={() => handleDelete(u._id, u.name)} className="btn btn-sm" style={{ background: 'var(--gray-100)', color: 'var(--gray-600)', border: 'none' }}>Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
              {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setFilters((f) => ({ ...f, page: p }))}
                  className="btn btn-sm"
                  style={{
                    background: filters.page === p ? 'var(--red-600)' : 'var(--gray-100)',
                    color: filters.page === p ? 'white' : 'var(--gray-700)',
                  }}
                >{p}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
