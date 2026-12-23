import React from 'react';

export function Switch({ checked, onChange, disabled = false, label }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body)', color: 'var(--text-primary)' }}>
      <span onClick={disabled ? undefined : onChange} style={{
        width: 34, height: 20, borderRadius: 'var(--radius-pill)',
        background: checked ? 'var(--accent)' : 'var(--border-light)',
        position: 'relative', transition: 'background var(--dur-standard) var(--ease-standard)',
      }}>
        <span style={{
          position: 'absolute', top: 2, left: checked ? 16 : 2,
          width: 16, height: 16, borderRadius: '50%', background: '#fff',
          transition: 'left var(--dur-standard) var(--ease-standard)',
          boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
        }} />
      </span>
      {label}
    </label>
  );
}
