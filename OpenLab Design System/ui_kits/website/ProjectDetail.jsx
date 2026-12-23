function ProjectDetail({ id, onBack }) {
  const { Badge, Tag, Button, IconButton } = window.OpenLabDesignSystem_6a83ff;
  const p = window.PROJECTS.find((x) => x.id === id) || window.PROJECTS[0];
  return (
    <div style={{ fontFamily: 'var(--font-mono)', background: '#fff' }}>
      <div style={{ background: 'var(--bg-dark)', padding: '32px 48px' }}>
        <div onClick={onBack} style={{ color: 'var(--text-on-dark-tertiary)', fontSize: 11, cursor: 'pointer', marginBottom: 20 }}>← voltar</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--text-on-dark)' }}>{p.name}</div>
            <p style={{ fontSize: 12, color: 'var(--text-on-dark-secondary)', maxWidth: 480 }}>{p.desc}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              {p.tags.map((t) => <Tag key={t}>{t}</Tag>)}
            </div>
          </div>
          <Button>⭐ Star {p.stars}</Button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 240px', gap: 32, padding: '32px 48px' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 10 }}># README.md</div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.8, marginBottom: 16 }}>
            {p.name} é distribuído sob licença {p.license}. Escrito em {p.lang}, com testes de integração e CI aberto — todo commit e discussão de design fica público no repositório.
          </p>
          <div style={{ background: '#0D1F1A', color: '#A0C4B8', borderRadius: 6, padding: 16, fontSize: 12, lineHeight: 1.7 }}>
            $ git clone https://github.com/openlab-software/{p.name}<br />
            $ cd {p.name} &amp;&amp; make install
          </div>
        </div>
        <div>
          <div style={{ fontSize: 10, letterSpacing: 2, color: 'var(--text-tertiary)', marginBottom: 8 }}>SOBRE</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11, color: 'var(--text-secondary)' }}>
            <div>Linguagem: <b style={{ color: 'var(--text-primary)' }}>{p.lang}</b></div>
            <div>Licença: <b style={{ color: 'var(--text-primary)' }}>{p.license}</b></div>
            <div>Stars: <b style={{ color: 'var(--text-primary)' }}>{p.stars}</b></div>
          </div>
          <div style={{ marginTop: 20 }}><Badge tone="success">Manutenção ativa</Badge></div>
        </div>
      </div>
    </div>
  );
}
window.ProjectDetail = ProjectDetail;
