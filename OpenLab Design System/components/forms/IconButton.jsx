import React from 'react';
import { Button } from './Button.jsx';

export function IconButton({ icon, size = 'md', variant = 'ghost', disabled = false, onClick, 'aria-label': label }) {
  const px = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const v = {
    primary: { background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)' },
    secondary: { background: 'transparent', color: 'var(--accent)', border: '1px solid var(--accent)' },
    ghost: { background: 'transparent', color: 'var(--text-primary)', border: '1px solid var(--border-light)' },
  }[variant];
  return (
    <button
      aria-label={label}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        width: px, height: px, borderRadius: 'var(--radius-md)',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.45 : 1,
        transition: 'background var(--dur-fast) var(--ease-standard)',
        ...v,
      }}
    >
      {icon}
    </button>
  );
}
