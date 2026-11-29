import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getPublicStats } from '../api/admin';

export default function SplashScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = React.useState(null);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
    // Load public stats
    getPublicStats()
      .then((res) => setStats(res.data.stats))
      .catch(() => {});
  }, [user, navigate]);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--white)' }}>
      {/* Hero */}
      <div style={{
        background: 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 50%, #ef4444 100%)',
        padding: '80px 24px', textAlign: 'center', color: 'white',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Decorative circles */}
        <div style={{ position: 'absolute', top: -60, right: -60, width: 300, height: 300, borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} aria-hidden="true" />
        <div style={{ position: 'absolute', bottom: -80, left: -80, width: 400, height: 400, borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} aria-hidden="true" />

        <div style={{ position: 'relative', maxWidth: 600, margin: '0 auto' }}>
          <div style={{ fontSize: 72, marginBottom: 16 }} aria-hidden="true">🩸</div>
          <h1 style={{ fontSize: 48, fontWeight: 900, marginBottom: 8, lineHeight: 1.1 }}>BloodLink</h1>
          <p style={{ fontSize: 18, opacity: 0.9, marginBottom: 8, fontWeight: 500 }}>
            Smart Emergency Blood Request System
          </p>
          <p style={{ fontSize: 15, opacity: 0.75, marginBottom: 40, lineHeight: 1.6 }}>
            Connect Blood · Save Lives<br />
            Faster · Smarter · Reach More · Save More Lives
          </p>

          {/* Stats */}
          {stats && (
            <div style={{ display: 'flex', gap: 32, justifyContent: 'center', marginBottom: 40, flexWrap: 'wrap' }}>
              {[
                { label: 'Registered Donors', value: stats.totalDonors },
                { label: 'Lives Saved', value: stats.livesSaved },
                { label: 'Available Now', value: stats.availableDonors },
              ].map((s) => (
                <div key={s.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 32, fontWeight: 900 }}>{s.value}</div>
                  <div style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/register" className="btn btn-lg" style={{ background: 'white', color: 'var(--red-700)', fontWeight: 800 }}>
              Get Started →
            </Link>
            <Link to="/login" className="btn btn-lg" style={{ background: 'rgba(255,255,255,0.15)', color: 'white', border: '2px solid rgba(255,255,255,0.4)' }}>
              Sign In
            </Link>
          </div>
        </div>
      </div>

      {/* Features */}
      <div style={{ padding: '64px 24px', maxWidth: 1100, margin: '0 auto' }}>
        <h2 style={{ textAlign: 'center', fontSize: 28, fontWeight: 800, color: 'var(--gray-900)', marginBottom: 8 }}>
          Why BloodLink?
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--gray-500)', marginBottom: 48 }}>
          Real-time, location-based emergency blood donor matching
        </p>

        <div className="grid-4">
          {[
            { icon: '📍', title: 'GPS-Based Matching', desc: 'Find compatible donors within a configurable proximity radius instantly.' },
            { icon: '📱', title: 'SMS Alerts', desc: 'Donors receive SMS alerts — no internet needed on their end.' },
            { icon: '🛡️', title: 'Fake Request Detection', desc: 'Progressive warnings and account suspension for false requests.' },
            { icon: '🏆', title: 'Rewards & Recognition', desc: 'Donors earn badges and points for every life-saving donation.' },
            { icon: '🔴', title: 'Live Status Updates', desc: 'Real-time donor response tracking via WebSocket.' },
            { icon: '📋', title: 'Digital Blood Passport', desc: 'Verified donor identity and donation history in one place.' },
            { icon: '🏥', title: 'Hospital Dashboard', desc: 'Hospitals manage requests, view donor responses and analytics.' },
            { icon: '⚡', title: 'Emergency Mode', desc: 'One-click emergency broadcast to all nearby compatible donors.' },
          ].map((f) => (
            <div key={f.title} className="card" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 36, marginBottom: 12 }} aria-hidden="true">{f.icon}</div>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 6 }}>{f.title}</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', lineHeight: 1.5 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div style={{ background: 'var(--red-600)', padding: '64px 24px', textAlign: 'center', color: 'white' }}>
        <div style={{ fontSize: 40, marginBottom: 16 }} aria-hidden="true">🩸</div>
        <h2 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>Be a Donor. Be a Hero.</h2>
        <p style={{ opacity: 0.85, marginBottom: 32, fontSize: 16 }}>Give Blood. Give Life. Save Lives.</p>
        <Link to="/register?role=donor" className="btn btn-lg" style={{ background: 'white', color: 'var(--red-700)', fontWeight: 800 }}>
          Join BloodLink Today →
        </Link>
      </div>

      {/* Footer */}
      <footer style={{ padding: '24px', textAlign: 'center', color: 'var(--gray-400)', fontSize: 13, borderTop: '1px solid var(--gray-100)' }}>
        © 2025 BloodLink. Connect Blood, Save Lives.
      </footer>
    </div>
  );
}
