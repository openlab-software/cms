import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { api, type Installation, type JsonSchema, type PluginPackage } from '../lib/api';
import { ask, Badge, Button, Check, ErrorBox, Field, PageHead, s, statusTone, Table, TableBody, Td, Tr } from '../ui/components';
import { SchemaForm } from '../ui/SchemaForm';

const PERMISSION_LABEL: Record<string, string> = {
  'integration.connections:write': 'Criar conexões com sistemas externos',
  'integration.mappings:write': 'Definir como os dados externos são lidos',
  'catalog.collections:write': 'Criar coleções de conteúdo',
  'catalog.dataSources:write': 'Criar fontes de dados para os blocos',
  'content.blockTypes:write': 'Adicionar novos tipos de bloco ao editor',
  'content.templates:write': 'Criar templates de página',
  'content.pages:write': 'Criar e publicar páginas',
  'events:subscribe': 'Receber eventos do site (ex.: página publicada)',
  'admin.actions:write': 'Oferecer ações no painel',
  'backend:render': 'Gerar o HTML dos próprios blocos (sanitizado pelo CMS)',
};
const describe = (p: string, settings: Record<string, unknown>) => {
  const resolved = p.replace(/\{\{\s*settings\.(\w+)\s*\}\}/g, (_, k: string) => String(settings[k] ?? `<${k}>`));
  return resolved.startsWith('network:') ? `Acessar a rede: ${resolved.slice(8)}` : PERMISSION_LABEL[p] ?? p;
};

export function Store() {
  const store = useQuery({ queryKey: ['store'], queryFn: () => api<PluginPackage[]>('/plugins/store') });
  const inst = useQuery({ queryKey: ['installations'], queryFn: () => api<Installation[]>('/plugins/installations') });
  const installed = new Map((inst.data ?? []).map((i) => [i.pluginId, i]));
  const qc = useQueryClient();
  const sync = useMutation({
    mutationFn: () => api<{ added: number; updated: number; errors: string[]; registryUrl: string }>('/plugins/registry/sync', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['store'] }),
  });
  return (
    <>
      <PageHead title="Loja de plugins"><Button onPress={() => sync.mutate()} isDisabled={sync.isPending}>{sync.isPending ? 'Atualizando…' : 'Atualizar do registro'}</Button></PageHead>
      <p className={s.muted}>Plugins do build (com componentes no site) e do registro remoto (verificados por sha256; blocos gerados pelo backend do plugin).</p>
      {sync.data && <div className={sync.data.errors.length ? s.alert.error : s.alert.ok}>
        Registro {sync.data.registryUrl || '(não configurado)'}: {sync.data.added} novo(s), {sync.data.updated} atualizado(s).
        {sync.data.errors.length > 0 && <ul>{sync.data.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      </div>}
      <ErrorBox error={store.error ?? sync.error} />
      <div className={s.grid}>
        {(store.data ?? []).map((p) => {
          const i = installed.get(p.id);
          return (
            <div key={p.id} className={s.card}>
              <div className={s.row}><strong>{p.name}</strong><Badge>{p.category}</Badge><Badge>{p.source === 'REGISTRY' ? 'registro' : 'build'}</Badge>{i && <Badge tone={statusTone(i.status)}>{i.status}</Badge>}</div>
              <span className={s.muted}>{p.summary}</span>
              <span className={s.help}>{p.publisher} · v{p.version}</span>
              <div><Link className={s.btn.secondary} to="/loja/$pluginId" params={{ pluginId: p.id }}>{i ? 'Detalhes' : 'Ver e instalar'}</Link></div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function StorePlugin() {
  const { pluginId } = useParams({ from: '/loja/$pluginId' });
  const qc = useQueryClient();
  const pkg = useQuery({ queryKey: ['store', pluginId], queryFn: () => api<PluginPackage>(`/plugins/store/${pluginId}`) });
  const inst = useQuery({ queryKey: ['installations'], queryFn: () => api<Installation[]>('/plugins/installations') });
  const current = inst.data?.find((i) => i.pluginId === pluginId && i.status !== 'FAILED');
  const m = pkg.data?.manifest;
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [accepted, setAccepted] = useState(false);
  const [backendUrl, setBackendUrl] = useState<string | null>(null);
  const install = useMutation({
    mutationFn: () => api<Installation>('/plugins/installations', {
      method: 'POST', body: { pluginId, settings, secrets, acceptedPermissions: accepted ? m?.permissions ?? [] : [], backendUrl: backendUrl ?? m?.backend?.defaultUrl ?? '' },
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['installations'] }); void qc.invalidateQueries({ queryKey: ['pages'] }); },
  });
  const contributes = useMemo(() => Object.entries(m?.contributes ?? {}).filter(([, v]) => Array.isArray(v) && v.length), [m]);
  if (!m) return <ErrorBox error={pkg.error} />;
  const LABEL: Record<string, string> = { connections: 'Conexões', collections: 'Coleções', dataSources: 'Fontes de dados', blockTypes: 'Blocos', pageTemplates: 'Páginas/templates', adminPages: 'Telas do admin', eventSubscriptions: 'Eventos', actions: 'Ações no painel' };
  return (
    <>
      <PageHead title={m.name}><Badge>{m.category}</Badge><Badge>v{m.version}</Badge></PageHead>
      <p>{m.description ?? m.summary}</p>
      <div className={s.card}>
        <h2>O que o plugin adiciona</h2>
        <ul>{contributes.map(([k, v]) => <li key={k}><strong>{LABEL[k] ?? k}:</strong> {(v as { name?: string; label?: string; key: string }[]).map((x) => x.name ?? x.label ?? x.key).join(', ')}</li>)}</ul>
      </div>
      {install.data && (
        <div className={install.data.status === 'ACTIVE' ? s.alert.ok : s.alert.error}>
          {install.data.status === 'ACTIVE' ? 'Instalado e ativo. As páginas do plugin já estão publicadas.' : `Instalação falhou e foi desfeita: ${install.data.lastError}`}
          {' '}<Link to="/plugins">Ver plugins instalados</Link>
        </div>
      )}
      {current ? (
        <div className={s.alert.info}>Plugin já instalado ({current.status}). Gerencie em <Link to="/plugins">Plugins instalados</Link>.</div>
      ) : (
        <form className={s.card} onSubmit={(e) => { e.preventDefault(); install.mutate(); }}>
          <h2>Configuração</h2>
          <SchemaForm schema={(m.settings?.schema ?? {}) as JsonSchema} value={settings} onChange={setSettings} />
          {(m.settings?.secrets ?? []).map((sec: { key: string; title: string; required?: boolean }) => (
            <Field key={sec.key} label={sec.title} type="password" isRequired={sec.required} value={secrets[sec.key] ?? ''}
              description="Guardado cifrado na conexão; nunca é exibido de novo." onChange={(v) => setSecrets({ ...secrets, [sec.key]: v })} />
          ))}
          {m.backend && <>
            <h2>Backend do plugin</h2>
            <Field label="Endereço (host:porta)" value={backendUrl ?? m.backend.defaultUrl ?? ''} onChange={setBackendUrl} isRequired
              description="Serviço do próprio plugin (gRPC, cms.plugin.v1.PluginRuntimeService). O core confere a identidade antes de instalar." />
          </>}
          <h2>Permissões solicitadas</h2>
          <ul>{(m.permissions ?? []).map((p: string) => <li key={p}>{describe(p, { ...defaultsOf(m.settings?.schema), ...settings })}</li>)}</ul>
          <Check isSelected={accepted} onChange={setAccepted}>Aceito conceder essas permissões ao plugin</Check>
          <div><Button type="submit" variant="primary" isDisabled={!accepted || install.isPending}>{install.isPending ? 'Instalando…' : 'Instalar'}</Button></div>
          <ErrorBox error={install.error} />
        </form>
      )}
    </>
  );
}

const defaultsOf = (schema?: JsonSchema) =>
  Object.fromEntries(Object.entries(schema?.properties ?? {}).filter(([, p]) => p.default !== undefined).map(([k, p]) => [k, p.default]));

export function Installed() {
  const qc = useQueryClient();
  const inst = useQuery({ queryKey: ['installations'], queryFn: () => api<Installation[]>('/plugins/installations') });
  const [open, setOpen] = useState<string | null>(null);
  const log = useQuery({ queryKey: ['install-log', open], enabled: !!open, queryFn: () => api<{ operation: string; contributionKey: string; status: string; detail: string }[]>(`/plugins/installations/${open}/log`) });
  const uninstall = useMutation({
    mutationFn: (id: string) => api(`/plugins/installations/${id}`, { method: 'DELETE' }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['installations'] }); void qc.invalidateQueries({ queryKey: ['pages'] }); },
  });
  return (
    <>
      <PageHead title="Plugins instalados"><Link className={s.btn.secondary} to="/loja">Loja</Link></PageHead>
      <ErrorBox error={inst.error ?? uninstall.error} />
      {inst.data?.length === 0 && <span className={s.muted}>Nenhum plugin instalado.</span>}
      {(inst.data ?? []).map((i) => (
        <div key={i.id} className={s.card}>
          <div className={s.row}><strong>{i.pluginId}</strong><Badge>v{i.version}</Badge><Badge tone={statusTone(i.status)}>{i.status}</Badge>
            {i.backendUrl && <Badge tone={i.backendStatus === 'UP' ? 'ok' : 'danger'}>backend {i.backendStatus === 'UP' ? 'no ar' : 'fora do ar'} · {i.backendUrl}</Badge>}</div>
          <PluginActions installation={i} />
          {i.lastError && <div className={s.alert.error}>{i.lastError}</div>}
          <pre className={s.mono}>{JSON.stringify(i.settings, null, 2)}</pre>
          <div className={s.row}>
            <Button onPress={() => setOpen(open === i.id ? null : i.id)}>{open === i.id ? 'Ocultar registro' : 'Ver registro da instalação'}</Button>
            <Button variant="danger" isDisabled={uninstall.isPending} onPress={() => { ask(`Desinstalar ${i.pluginId}?`, () => uninstall.mutate(i.id), { action: 'Desinstalar', detail: 'As páginas, blocos, fontes e a conexão criados pelo plugin serão removidos.' }); }}>Desinstalar</Button>
          </div>
          {open === i.id && (
            <Table><TableBody>{(log.data ?? []).map((st, n) => (
              <Tr key={n}><Td>{st.operation}</Td><Td>{st.contributionKey}</Td><Td><Badge tone={statusTone(st.status === 'DONE' ? 'ACTIVE' : st.status)}>{st.status}</Badge></Td><Td>{st.detail}</Td></Tr>
            ))}</TableBody></Table>
          )}
        </div>
      ))}
    </>
  );
}

interface ActionDef { key: string; label: string; description?: string; inputSchema?: JsonSchema; confirm?: string }

/** Ações declaradas no manifesto (contributes.actions), executadas pelo backend do plugin. */
function PluginActions({ installation }: { installation: Installation }) {
  const pkg = useQuery({ queryKey: ['store', installation.pluginId], queryFn: () => api<PluginPackage>(`/plugins/store/${installation.pluginId}`) });
  const actions: ActionDef[] = pkg.data?.manifest?.contributes?.actions ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [input, setInput] = useState<Record<string, unknown>>({});
  const run = useMutation({
    mutationFn: (a: ActionDef) => api<{ output: unknown }>(`/plugins/installations/${installation.id}/actions/${a.key}`, { method: 'POST', body: { input } }),
    onSuccess: () => { setInput({}); setOpen(null); },
  });
  const start = (a: ActionDef) => (a.confirm ? ask(a.confirm, () => run.mutate(a), { action: 'Executar', danger: false }) : run.mutate(a));
  if (!actions.length) return null;
  const current = actions.find((a) => a.key === open);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className={s.row}>
        {actions.map((a) => (
          <Button key={a.key} onPress={() => {
            if (a.inputSchema) { setOpen(a.key); setInput({}); return; }
            start(a);
          }}>{a.label}</Button>
        ))}
      </div>
      {current?.inputSchema && (
        <form className={s.card} onSubmit={(e) => { e.preventDefault(); start(current); }}>
          <strong>{current.label}</strong>
          {current.description && <span className={s.help}>{current.description}</span>}
          <SchemaForm schema={current.inputSchema} value={input} onChange={setInput} />
          <div className={s.row}><Button type="submit" variant="primary" isDisabled={run.isPending}>Executar</Button><Button variant="ghost" onPress={() => setOpen(null)}>Cancelar</Button></div>
        </form>
      )}
      <ErrorBox error={run.error} />
      {run.data !== undefined && <pre className={s.mono} style={{ maxHeight: 260, overflow: 'auto' }}>{JSON.stringify(run.data.output, null, 2)}</pre>}
    </div>
  );
}
