const PROJECTS = [
  { id: 'labkit', name: 'labkit', desc: 'Toolkit de componentes React para dashboards internos.', lang: 'TypeScript', stars: 842, license: 'MIT', tags: ['ui', 'react'] },
  { id: 'flowctl', name: 'flowctl', desc: 'CLI para orquestrar pipelines de dados open source.', lang: 'Go', stars: 1203, license: 'Apache-2.0', tags: ['cli', 'data'] },
  { id: 'mesh-auth', name: 'mesh-auth', desc: 'Camada de autenticação zero-trust para microsserviços.', lang: 'Rust', stars: 615, license: 'MIT', tags: ['security', 'infra'] },
  { id: 'greenqueue', name: 'greenqueue', desc: 'Fila de mensagens leve com foco em baixa latência.', lang: 'Go', stars: 398, license: 'MIT', tags: ['infra', 'queue'] },
  { id: 'lab-forms', name: 'lab-forms', desc: 'Validação de formulários declarativa para TypeScript.', lang: 'TypeScript', stars: 271, license: 'MIT', tags: ['ui', 'forms'] },
  { id: 'porthole', name: 'porthole', desc: 'Observabilidade e tracing distribuído self-hosted.', lang: 'Python', stars: 954, license: 'Apache-2.0', tags: ['infra', 'observability'] },
];
window.PROJECTS = PROJECTS;
function Home({ onOpen, onDocs }) {
  const { Button, Tag, Badge, Card } = window.OpenLabDesignSystem_6a83ff;
  return (
    <div style={{ fontFamily: 'var(--font-mono)' }}>
      <div style={{ background: 'var(--bg-dark)', padding: '64px 48px 56px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 56 }}>
          <img src="../../assets/logo/lockup-dark.svg" style={{ height: 44 }} />
          <div style={{ display: 'flex', gap: 24, fontSize: 12, color: 'var(--text-on-dark-secondary)' }}>
            <span style={{ cursor: 'pointer' }}>Projetos</span>
            <span style={{ cursor: 'pointer' }} onClick={onDocs}>Docs</span>
            <span style={{ cursor: 'pointer' }}>Comunidade</span>
          </div>
          <Button variant="secondary" size="sm" style={{ borderColor: 'var(--accent-bright)', color: 'var(--accent-bright)' }}>GitHub →</Button>
        </div>
        <div style={{ maxWidth: 680 }}>
          <div style={{ fontSize: 10, letterSpacing: 3, color: 'var(--text-on-dark-tertiary)', marginBottom: 16 }}>OPEN SOURCE SOLUTIONS</div>
          <div style={{ fontSize: 46, fontWeight: 200, color: 'var(--text-on-dark)', letterSpacing: -1, lineHeight: 1.1 }}>Software aberto,</div>
          <div style={{ fontSize: 46, fontWeight: 700, color: 'var(--accent-bright)', letterSpacing: -1, lineHeight: 1.1, marginBottom: 20 }}>construído em público.</div>
          <p style={{ fontSize: 13, color: 'var(--text-on-dark-secondary)', lineHeight: 1.7, maxWidth: 520 }}>
            A OpenLab é um laboratório de software open source: ferramentas, bibliotecas e serviços publicados com rigor técnico e abertura total de código.
          </p>
          <div style={{ display: 'flex', gap: 12, marginTop: 28 }}>
            <Button>Explorar projetos</Button>
            <Button variant="ghost" style={{ color: 'var(--text-on-dark)' }}>Ler o manual de marca</Button>
          </div>
        </div>
      </div>
      <div style={{ padding: '48px 48px 64px', background: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 24 }}>
          <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--accent)' }}>Projetos</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Tag active>Todos</Tag><Tag>ui</Tag><Tag>infra</Tag><Tag>cli</Tag>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16 }}>
          {PROJECTS.map((p) => (
            <div key={p.id} onClick={() => onOpen(p.id)} style={{ cursor: 'pointer' }}>
              <Card style={{ height: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <b style={{ fontSize: 14, color: 'var(--text-primary)' }}>{p.name}</b>
                  <Badge tone="accent">{p.license}</Badge>
                </div>
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, minHeight: 48 }}>{p.desc}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-tertiary)', marginTop: 8 }}>
                  <span>{p.lang}</span><span>★ {p.stars}</span>
                </div>
              </Card>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
window.Home = Home;
