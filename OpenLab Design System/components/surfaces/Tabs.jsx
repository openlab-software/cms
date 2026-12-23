import React, { useState } from 'react';

export function Tabs({ tabs = [], defaultIndex = 0 }) {
  const [i, setI] = useState(defaultIndex);
  return (
    <div>
      <div style={{ display: 'flex', gap: 'var(--space-6)', borderBottom: '1px solid var(--border-light)' }}>
        {tabs.map((t, idx) => (
          <div key={t.label} onClick={() => setI(idx)} style={{
            fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body-sm)', fontWeight: 600,
            padding: '10px 2px', cursor: 'pointer',
            color: idx === i ? 'var(--accent)' : 'var(--text-tertiary)',
            borderBottom: idx === i ? '2px solid var(--accent)' : '2px solid transparent',
            marginBottom: -1,
          }}>
            {t.label}
          </div>
        ))}
      </div>
      <div style={{ padding: 'var(--space-4) 0', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-body)', color: 'var(--text-primary)' }}>
        {tabs[i] && tabs[i].content}
      </div>
    </div>
  );
}
