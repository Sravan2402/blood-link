import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';

export default function DonorPassportPage() {
  const { user } = useAuth();
  const eligible = user?.lastDonationDate
    ? (Date.now() - new Date(user.lastDonationDate).getTime()) / (1000 * 60 * 60 * 24) >= 56
    : true;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Digital Blood Passport</h1>
        <p className="page-subtitle">Your verified donor identity</p>
      </div>

      {/* Passport card */}
      <div style={{
        background: 'linear-gradient(135deg, #7f1d1d, #dc2626)',
        borderRadius: 20, padding: 32, color: 'white', marginBottom: 24,
        maxWidth: 480, boxShadow: '0 20px 40px rgba(220,38,38,0.3)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 28 }}>
          <div>
            <div style={{ fontSize: 11, opacity: 0.7, textTransform: 'uppercase', letterSpacing: 1 }}>Digital Blood Passport</div>
            <div style={{ fontSize: 20, fontWeight: 900 }}>🩸 BloodLink</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Donor ID</div>
            <div style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700 }}>{user?.donorId || '—'}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>👤</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{user?.name}</div>
            <div style={{ fontSize: 13, opacity: 0.8 }}>Blood Group: {user?.bloodGroup || '—'}</div>
          </div>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 900, color: 'var(--red-700)' }}>
            {user?.bloodGroup || '?'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 24 }}>
          <div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Total Donations</div>
            <div style={{ fontSize: 28, fontWeight: 900 }}>{user?.totalDonations || 0}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Est. Lives Saved</div>
            <div style={{ fontSize: 28, fontWeight: 900 }}>~{(user?.totalDonations || 0) * 3}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>Eligibility</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: eligible ? '#86efac' : '#fca5a5' }}>
              {eligible ? '✅ Eligible' : '⏳ Not Yet'}
            </div>
          </div>
        </div>
      </div>

      {/* Share link */}
      {user?.donorId && (
        <div className="card" style={{ maxWidth: 480, marginBottom: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Share Your Passport</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              readOnly
              value={`${window.location.origin}/passport/${user.donorId}`}
              className="form-input"
              style={{ fontSize: 12, flex: 1 }}
              onClick={(e) => e.target.select()}
              aria-label="Passport URL"
            />
            <button
              onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/passport/${user.donorId}`); }}
              className="btn btn-secondary btn-sm"
            >
              Copy
            </button>
          </div>
        </div>
      )}

      {/* Badges */}
      {user?.badges?.length > 0 && (
        <div className="card" style={{ maxWidth: 480, marginBottom: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>🏆 Achievements</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {user.badges.map((b) => (
              <span key={b} style={{ padding: '6px 14px', borderRadius: 'var(--radius-full)', background: 'var(--red-50)', color: 'var(--red-700)', fontSize: 13, fontWeight: 600, border: '1px solid var(--red-200)' }}>
                🏅 {b}
              </span>
            ))}
          </div>
        </div>
      )}

      <Link to={`/passport/${user?.donorId}`} className="btn btn-outline" style={{ maxWidth: 480 }}>
        View Public Passport →
      </Link>
    </div>
  );
}
