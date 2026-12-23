import React from 'react';

const tones = {
  neutral: { background: 'var(--bg-subtle)', color: 'var(--text-secondary)' },
  accent: { background: 'var(--bg-support)', color: 'var(--accent)' },
  success: { background: 'var(--accent)', color: '#fff' },
  danger: { background: 'var(--color-error-bg)', color: 'var(--color-error)' },
};

export function Badge({ children, tone = 'neutral' }) {
  return (
    <span style={{
      fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
      letterSpacing: 0.5, padding: '3px 8px', borderRadius: 'var(--radius-sm)',
      display: 'inline-block', ...tones[tone],
    }}>
      {children}
    </span>
  );
}
