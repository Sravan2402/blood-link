import React from 'react';
import { NavLink } from 'react-router-dom';

export default function Sidebar({ items }) {
  return (
    <aside style={{
      width: 220, background: 'var(--white)', borderRight: '1px solid var(--gray-200)',
      display: 'flex', flexDirection: 'column', padding: '24px 0',
      minHeight: 'calc(100vh - 64px)', position: 'sticky', top: 64, flexShrink: 0,
    }}>
      <nav aria-label="Sidebar navigation">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.exact}
            aria-label={item.label}
            style={({ isActive }) => ({
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '11px 24px', textDecoration: 'none', fontSize: 14,
              fontWeight: isActive ? 600 : 500,
              color: isActive ? 'var(--red-600)' : 'var(--gray-600)',
              background: isActive ? 'var(--red-50)' : 'transparent',
              borderRight: isActive ? '3px solid var(--red-600)' : '3px solid transparent',
              transition: 'all 0.15s',
            })}
          >
            <span style={{ fontSize: 18 }}>{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
