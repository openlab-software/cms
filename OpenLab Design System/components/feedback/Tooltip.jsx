import React, { useState } from 'react';

export function Tooltip({ children, label, side = 'top' }) {
  const [show, setShow] = useState(false);
  const pos = { top: { bottom: '120%' }, bottom: { top: '120%' } }[side] || { bottom: '120%' };
  return (
    <span style={{ position: 'relative', display: 'inline-block' }} onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && (
        <span style={{
          position: 'absolute', left: '50%', transform: 'translateX(-50%)', ...pos,
          background: 'var(--bg-dark)', color: 'var(--text-on-dark)',
          fontFamily: 'var(--font-mono)', fontSize: 10, padding: '5px 9px',
          borderRadius: 'var(--radius-sm)', whiteSpace: 'nowrap', zIndex: 10,
        }}>
          {label}
        </span>
      )}
    </span>
  );
}
