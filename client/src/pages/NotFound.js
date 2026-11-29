import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/common/Navbar';

export default function NotFound() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)' }}>
      <Navbar />
      <div style={{ textAlign: 'center', padding: '80px 24px' }}>
        <div style={{ fontSize: 80 }} aria-hidden="true">🩸</div>
        <h1 style={{ fontSize: 40, fontWeight: 900, color: 'var(--red-600)', margin: '16px 0 8px' }}>404</h1>
        <p style={{ fontSize: 18, color: 'var(--gray-600)', marginBottom: 32 }}>Page not found</p>
        <Link to="/" className="btn btn-primary">Go Home</Link>
      </div>
    </div>
  );
}
