import React from 'react';

export function Select({ label, value, onChange, options = [], disabled = false }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'var(--font-mono)' }}>
      {label && <span style={{ fontSize: 10, letterSpacing: 'var(--ls-label)', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>{label}</span>}
      <select
        value={value}
        disabled={disabled}
        onChange={onChange}
        style={{
          fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body)',
          padding: '9px 12px', borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border-light)', background: disabled ? 'var(--bg-subtle)' : '#fff',
          color: 'var(--text-primary)',
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
