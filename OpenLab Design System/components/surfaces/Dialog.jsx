import React from 'react';

export function Dialog({ open, title, children, onClose }) {
  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(13,31,26,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: '#fff', borderRadius: 'var(--radius-lg)', padding: 'var(--space-6)',
        width: 400, boxShadow: 'var(--shadow-raised)', fontFamily: 'var(--font-mono)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
          <span style={{ fontSize: 'var(--fs-h3)', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</span>
          <span onClick={onClose} style={{ cursor: 'pointer', color: 'var(--text-tertiary)' }}>×</span>
        </div>
        <div style={{ fontSize: 'var(--fs-body)', color: 'var(--text-secondary)' }}>{children}</div>
      </div>
    </div>
  );
}
