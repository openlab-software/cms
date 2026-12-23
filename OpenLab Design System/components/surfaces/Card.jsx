import React from 'react';

export function Card({ children, dark = false, accent, style }) {
  return (
    <div style={{
      background: dark ? 'var(--surface-card-dark)' : 'var(--surface-card)',
      borderRadius: 'var(--radius-md)',
      border: dark ? '1px solid var(--border-dark)' : '1px solid var(--border-light)',
      boxShadow: dark ? 'none' : 'var(--shadow-card)',
      padding: 'var(--space-5)',
      position: 'relative',
      paddingLeft: accent ? 'calc(var(--space-5) + 4px)' : 'var(--space-5)',
      color: dark ? 'var(--text-on-dark)' : 'var(--text-primary)',
      fontFamily: 'var(--font-mono)',
      ...style,
    }}>
      {accent && <span style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 4, borderRadius: 2, background: accent }} />}
      {children}
    </div>
  );
}
