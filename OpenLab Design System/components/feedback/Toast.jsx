import React from 'react';

const tones = {
  info: { background: 'var(--bg-dark)', border: 'var(--color-line-dark)', accent: 'var(--accent-bright)' },
  success: { background: 'var(--bg-dark)', border: 'var(--color-line-dark)', accent: 'var(--accent-bright)' },
  error: { background: '#fff', border: 'var(--color-error-border)', accent: 'var(--color-error)' },
};

export function Toast({ message, tone = 'info', onClose }) {
  const t = tones[tone] || tones.info;
  const dark = tone !== 'error';
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
      borderRadius: 'var(--radius-md)', background: t.background,
      border: `1px solid ${t.border}`, boxShadow: 'var(--shadow-raised)',
      fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body-sm)',
      color: dark ? 'var(--text-on-dark)' : 'var(--color-error)', maxWidth: 320,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: t.accent, flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{message}</span>
      {onClose && <span onClick={onClose} style={{ cursor: 'pointer', opacity: 0.6 }}>×</span>}
    </div>
  );
}
