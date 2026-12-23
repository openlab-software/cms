import React from 'react';

export function Input({ label, placeholder, value, onChange, error, disabled = false, type = 'text' }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'var(--font-mono)' }}>
      {label && <span style={{ fontSize: 10, letterSpacing: 'var(--ls-label)', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>{label}</span>}
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={onChange}
        style={{
          fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body)',
          padding: '9px 12px', borderRadius: 'var(--radius-sm)',
          border: `1px solid ${error ? 'var(--color-error)' : 'var(--border-light)'}`,
          background: disabled ? 'var(--bg-subtle)' : '#fff',
          color: 'var(--text-primary)', outline: 'none',
        }}
        onFocus={(e) => (e.target.style.borderColor = 'var(--focus-ring)')}
        onBlur={(e) => (e.target.style.borderColor = error ? 'var(--color-error)' : 'var(--border-light)')}
      />
      {error && <span style={{ fontSize: 10, color: 'var(--color-error)' }}>{error}</span>}
    </label>
  );
}
