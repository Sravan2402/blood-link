import React, { useState, useEffect } from 'react';
import { getLeaderboard } from '../api/donors';
import Navbar from '../components/common/Navbar';

const MEDAL = ['🥇', '🥈', '🥉'];

export default function Leaderboard() {
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getLeaderboard({ limit: 20 })
      .then((res) => setDonors(res.data.donors))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)' }}>
      <Navbar />
      <div style={{ maxWidth: 700, margin: '0 auto', padding: '32px 16px' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 48 }} aria-hidden="true">🏆</div>
          <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--gray-900)' }}>Donor Leaderboard</h1>
          <p style={{ color: 'var(--gray-500)', marginTop: 4 }}>Heroes who have saved the most lives</p>
        </div>

        {loading ? (
          <div className="loader-container"><div className="spinner" /></div>
        ) : (
          <div className="card">
            {donors.map((donor, i) => (
              <div key={donor._id} style={{
                display: 'flex', alignItems: 'center', gap: 16,
                padding: '14px 0', borderBottom: i < donors.length - 1 ? '1px solid var(--gray-100)' : 'none',
              }}>
                <div style={{ width: 32, textAlign: 'center', fontSize: i < 3 ? 24 : 18, fontWeight: 700, color: 'var(--gray-400)' }}>
                  {i < 3 ? MEDAL[i] : i + 1}
                </div>
                <div className="blood-badge blood-badge-sm">{donor.bloodGroup}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{donor.name}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                    {donor.badges?.slice(0, 3).map((b) => (
                      <span key={b} style={{ fontSize: 11, background: 'var(--red-50)', color: 'var(--red-700)', padding: '1px 8px', borderRadius: 'var(--radius-full)', fontWeight: 600 }}>
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--red-600)' }}>{donor.totalDonations}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>donations</div>
                </div>
              </div>
            ))}
            {donors.length === 0 && (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>
                No donors yet. Be the first hero!
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
