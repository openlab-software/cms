import React from 'react';

export function Tag({ children, active = false, onClick }) {
  return (
    <span
      onClick={onClick}
      style={{
        fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
        padding: '6px 14px', borderRadius: 'var(--radius-pill)',
        background: active ? 'var(--accent)' : 'var(--bg-support)',
        color: active ? '#fff' : 'var(--accent)',
        cursor: onClick ? 'pointer' : 'default', display: 'inline-block',
      }}
    >
      {children}
    </span>
  );
}
