import React from 'react';

export default function StatCard({ icon, label, value, color = 'var(--red-600)', trend }) {
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{
        width: 52, height: 52, borderRadius: 12, background: `${color}15`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 24, flexShrink: 0,
      }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--gray-900)', lineHeight: 1.1 }}>
          {value}
        </div>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 2 }}>{label}</div>
        {trend && (
          <div style={{ fontSize: 12, color: trend > 0 ? 'var(--green-600)' : 'var(--red-600)', marginTop: 2 }}>
            {trend > 0 ? '↑' : '↓'} {Math.abs(trend)}% this month
          </div>
        )}
      </div>
    </div>
  );
}
