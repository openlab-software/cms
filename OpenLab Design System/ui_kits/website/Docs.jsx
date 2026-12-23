function Docs({ onBack }) {
  const items = ['Introdução', 'Instalação', 'Configuração', 'Contribuindo', 'FAQ'];
  const [active, setActive] = React.useState(0);
  return (
    <div style={{ fontFamily: 'var(--font-mono)', display: 'grid', gridTemplateColumns: '220px 1fr', minHeight: 480 }}>
      <div style={{ background: 'var(--bg-support)', padding: '28px 20px' }}>
        <div onClick={onBack} style={{ color: 'var(--accent)', fontSize: 11, cursor: 'pointer', marginBottom: 20 }}>← voltar</div>
        <div style={{ fontSize: 10, letterSpacing: 2, color: 'var(--accent)', marginBottom: 12 }}>DOCUMENTAÇÃO</div>
        {items.map((it, i) => (
          <div key={it} onClick={() => setActive(i)} style={{
            fontSize: 12, padding: '8px 0', cursor: 'pointer',
            color: i === active ? 'var(--accent)' : 'var(--text-secondary)',
            fontWeight: i === active ? 700 : 400,
          }}>{it}</div>
        ))}
      </div>
      <div style={{ padding: '32px 48px', background: '#fff' }}>
        <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent)', marginBottom: 16 }}>{items[active]}</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.8, maxWidth: 560, marginBottom: 16 }}>
          Documentação técnica direta e sem rodeios — cada seção assume que quem lê já sabe programar, e vai direto ao comando ou decisão de design relevante.
        </p>
        <div style={{ background: '#0D1F1A', color: '#A0C4B8', borderRadius: 6, padding: 16, fontSize: 12 }}>
          npm install @openlab/labkit
        </div>
      </div>
    </div>
  );
}
window.Docs = Docs;
