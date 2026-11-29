import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../context/NotificationContext';
import { markRead, deleteNotification } from '../../api/notifications';

export default function NotificationPanel({ onClose }) {
  const { notifications, fetchNotifications, markAllAsRead } = useNotifications();
  const navigate = useNavigate();

  const handleMarkRead = async (id) => {
    await markRead(id);
    fetchNotifications();
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    await deleteNotification(id);
    fetchNotifications();
  };

  const handleClick = async (notif) => {
    if (!notif.isRead) await handleMarkRead(notif._id);
    if (notif.relatedRequest) {
      navigate(`/requests/${notif.relatedRequest._id || notif.relatedRequest}`);
      onClose();
    }
  };

  const typeIcon = (type) => {
    const icons = {
      blood_request: '🩸', request_accepted: '✅', request_declined: '❌',
      request_fulfilled: '🏥', warning: '⚠️', suspension: '⛔',
      reinstatement: '✅', donation_reminder: '💉', system: 'ℹ️',
    };
    return icons[type] || 'ℹ️';
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 98 }}
        aria-hidden="true"
      />
      {/* Panel */}
      <div style={{
        position: 'fixed', top: 64, right: 16, width: 360, maxHeight: '70vh',
        background: 'var(--white)', borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-xl)', zIndex: 99, overflow: 'hidden',
        display: 'flex', flexDirection: 'column', border: '1px solid var(--gray-200)',
      }}
        role="dialog"
        aria-label="Notifications"
      >
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--gray-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)' }}>Notifications</h3>
          <button onClick={markAllAsRead} style={{ fontSize: 12, color: 'var(--red-600)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
            Mark all read
          </button>
        </div>

        {/* Notification list */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {notifications.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--gray-400)' }}>
              <div style={{ fontSize: 32 }}>🔔</div>
              <p style={{ marginTop: 8, fontSize: 14 }}>No notifications yet</p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif._id}
                onClick={() => handleClick(notif)}
                style={{
                  padding: '12px 20px', borderBottom: '1px solid var(--gray-100)',
                  cursor: notif.relatedRequest ? 'pointer' : 'default',
                  background: notif.isRead ? 'var(--white)' : 'var(--red-50)',
                  display: 'flex', gap: 12, alignItems: 'flex-start',
                  transition: 'background 0.15s',
                }}
              >
                <span style={{ fontSize: 20, flexShrink: 0 }}>{typeIcon(notif.type)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-800)', marginBottom: 2 }}>{notif.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.4 }}>{notif.message}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-400)', marginTop: 4 }}>
                    {new Date(notif.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  onClick={(e) => handleDelete(e, notif._id)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-300)', fontSize: 16, padding: 2 }}
                  aria-label="Delete notification"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
