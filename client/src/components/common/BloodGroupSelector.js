import React from 'react';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function BloodGroupSelector({ value, onChange, label = 'Blood Group', required = false }) {
  return (
    <div className="form-group">
      {label && <label className="form-label">{label}{required && <span style={{ color: 'var(--red-600)' }}> *</span>}</label>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {BLOOD_GROUPS.map((bg) => (
          <button
            key={bg}
            type="button"
            onClick={() => onChange(bg)}
            aria-pressed={value === bg}
            style={{
              width: 52, height: 52, borderRadius: '50%', border: '2px solid',
              borderColor: value === bg ? 'var(--red-600)' : 'var(--gray-200)',
              background: value === bg ? 'var(--red-600)' : 'var(--white)',
              color: value === bg ? 'white' : 'var(--gray-700)',
              fontWeight: 700, fontSize: 13, cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {bg}
          </button>
        ))}
      </div>
    </div>
  );
}
