import React from 'react';

const sizes = {
  sm: { padding: '6px 12px', fontSize: 'var(--fs-body-sm)' },
  md: { padding: '9px 18px', fontSize: 'var(--fs-body)' },
  lg: { padding: '12px 24px', fontSize: 14 },
};

const variants = {
  primary: { background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)' },
  secondary: { background: 'transparent', color: 'var(--accent)', border: '1px solid var(--accent)' },
  ghost: { background: 'transparent', color: 'var(--text-primary)', border: '1px solid transparent' },
  danger: { background: 'var(--color-error)', color: '#fff', border: '1px solid var(--color-error)' },
};

export function Button({ children, variant = 'primary', size = 'md', icon, disabled = false, onClick, style }) {
  const v = variants[variant] || variants.primary;
  const s = sizes[size] || sizes.md;
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        fontFamily: 'var(--font-mono)',
        fontWeight: 600,
        letterSpacing: 0.2,
        borderRadius: 'var(--radius-md)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        transition: 'background var(--dur-fast) var(--ease-standard), opacity var(--dur-fast)',
        opacity: disabled ? 0.45 : 1,
        ...v,
        ...s,
        ...style,
      }}
    >
      {icon}
      {children}
    </button>
  );
}
