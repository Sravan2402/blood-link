import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import NotificationPanel from './NotificationPanel';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [showNotifications, setShowNotifications] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const dashboardPath =
    user?.role === 'admin' ? '/admin' : user?.role === 'hospital' ? '/hospital' : '/donor';

  return (
    <>
      <nav style={{
        background: 'var(--white)', borderBottom: '1px solid var(--gray-200)',
        padding: '0 24px', height: 64, display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 100,
        boxShadow: 'var(--shadow-sm)',
      }}>
        {/* Logo */}
        <Link to={user ? dashboardPath : '/'} style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8, background: 'var(--red-600)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18, color: 'white', fontWeight: 800,
          }}>🩸</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--red-600)', lineHeight: 1.1 }}>BloodLink</div>
            <div style={{ fontSize: 10, color: 'var(--gray-400)', lineHeight: 1 }}>Connect Blood · Save Lives</div>
          </div>
        </Link>

        {/* Desktop nav */}
        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* Notifications bell */}
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
              style={{
                position: 'relative', background: 'none', border: 'none', cursor: 'pointer',
                padding: '8px', borderRadius: '50%', fontSize: 20,
                color: showNotifications ? 'var(--red-600)' : 'var(--gray-600)',
              }}
            >
              🔔
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: 4, right: 4, width: 18, height: 18,
                  background: 'var(--red-600)', color: 'white', borderRadius: '50%',
                  fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* User info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--gray-800)' }}>{user.name}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-400)', textTransform: 'capitalize' }}>
                  {user.role}{user.bloodGroup ? ` · ${user.bloodGroup}` : ''}
                </div>
              </div>
              <button onClick={handleLogout} className="btn btn-secondary btn-sm" aria-label="Logout">
                Logout
              </button>
            </div>
          </div>
        )}

        {!user && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/login" className="btn btn-secondary btn-sm">Login</Link>
            <Link to="/register" className="btn btn-primary btn-sm">Register</Link>
          </div>
        )}
      </nav>

      {showNotifications && (
        <NotificationPanel onClose={() => setShowNotifications(false)} />
      )}
    </>
  );
}
