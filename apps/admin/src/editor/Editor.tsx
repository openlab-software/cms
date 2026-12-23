import { DragDropProvider } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api, ApiError, type BlockType, type DataSource, type Fragment, type Page, type Version, type VersionSummary, type Workflow,
} from '../lib/api';
import { ask, Badge, Button, Check, ErrorBox, Field, s, SelectField, statusTone } from '../ui/components';
import { Canvas } from './Canvas';
import * as css from './editor.css';
import { BlockInspector, Outline, Palette, ReviewPanel, VersionsPanel } from './Panels';
import { ROOT, useEditor, type Breakpoint, type Kind } from './store';

type Head = { id: string; title: string; route?: string; isPattern?: boolean; draft: VersionSummary | null; published: VersionSummary | null; fragment?: Fragment };
type Pending = null | 'REQUEST_CHANGES' | 'SCHEDULE' | 'EMERGENCY' | 'SUBMIT';
const STATUS: Record<string, string> = { DRAFT: 'Rascunho', IN_REVIEW: 'Em revisão', APPROVED: 'Aprovada', SCHEDULED: 'Agendada', PUBLISHED: 'Publicada' };

/**
 * Editor visual (páginas e fragmentos): paleta e estrutura à esquerda, canvas no centro (arrastar e soltar com
 * @dnd-kit/react, layout com @cms/layout-engine) e inspetor à direita. Salva sozinho (JSON Patch com rowVersion)
 * e conduz o fluxo editorial: enviar para revisão, aprovar, pedir alterações, agendar e publicar.
 */
export function Editor() {
  const { kind, itemId } = useParams({ from: '/editor/$kind/$itemId' }) as { kind: Kind; itemId: string };
  const qc = useQueryClient();
  const st = useEditor();
  const [tab, setTab] = useState<'block' | 'item' | 'review' | 'versions'>('block');
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const head = useQuery({
    queryKey: ['head', kind, itemId],
    queryFn: async (): Promise<Head> => {
      if (kind === 'page') {
        const p = await api<Page & { title?: string }>(`/pages/${itemId}`);
        return { id: p.id, title: p.routes[0]?.fullPath ?? '', route: p.routes[0]?.fullPath, isPattern: p.routes[0]?.isPattern, draft: p.draftVersion, published: p.publishedVersion };
      }
      const f = await api<Fragment>(`/content/fragment/${itemId}`);
      return { id: f.id, title: f.name, draft: f.draftVersion, published: f.publishedVersion, fragment: f };
    },
  });
  const types = useQuery({ queryKey: ['block-types'], queryFn: () => api<BlockType[]>('/block-types') });
  const sources = useQuery({ queryKey: ['data-sources'], queryFn: () => api<DataSource[]>('/data-sources') });
  const workflow = useQuery({ queryKey: ['workflow', kind], queryFn: () => api<Workflow>(`/workflows/${kind}`) });
  const versionId = head.data?.draft?.id; // versão aberta: a única editável e a que recebe as ações
  const viewId = versionId ?? head.data?.published?.id; // sem rascunho, mostra a publicada (somente leitura)
  const version = useQuery({ queryKey: ['version', kind, viewId], enabled: !!viewId, queryFn: () => api<Version>(`/versions/${kind}/${viewId}`) });
  const summary = version.data?.summary;
  const rowVersion = useRef(0);
  const typeMap = useMemo(() => new Map((types.data ?? []).map((t) => [t.code, t])), [types.data]);
  const editable = !!versionId && summary?.status === 'DRAFT';
  const locale = Object.keys(st.doc?.locales ?? {})[0] ?? 'pt-BR';

  useEffect(() => {
    if (version.data) { st.load(structuredClone(version.data.document)); rowVersion.current = version.data.summary.rowVersion; }
  }, [version.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { useEditor.getState().load(null as never); }, []);

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['head', kind, itemId] });
    void qc.invalidateQueries({ queryKey: ['version', kind] });
    void qc.invalidateQueries({ queryKey: ['review'] });
    void qc.invalidateQueries({ queryKey: ['versions', kind, itemId] });
    void qc.invalidateQueries({ queryKey: [kind === 'page' ? 'pages' : 'fragments'] });
    void qc.invalidateQueries({ queryKey: ['reviews'] });
  }, [qc, kind, itemId]);

  /* ---------- salvar (autosave) ---------- */
  const save = useMutation({
    mutationFn: async () => {
      const doc = useEditor.getState().doc!;
      const ops = [{ op: 'replace', path: '/tree', value: doc.tree }, ...(kind === 'page' ? [{ op: 'replace', path: '/locales', value: doc.locales }] : [])];
      return api<{ rowVersion: number; issues: { message: string }[] }>(`/versions/${kind}/${versionId}`, { method: 'PATCH', body: { rowVersion: rowVersion.current, operations: ops } });
    },
    onSuccess: (r) => {
      rowVersion.current = r.rowVersion;
      useEditor.getState().markSaved();
      setNotice(r.issues.length ? `Avisos: ${r.issues.map((i) => i.message).join('; ')}` : null);
    },
  });
  useEffect(() => {
    if (!st.dirty || !editable || save.isPending || save.isError) return;
    const h = setTimeout(() => save.mutate(), 1200);
    return () => clearTimeout(h);
  }, [st.doc, st.dirty, editable, save.isPending, save.isError]); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = async () => { if (useEditor.getState().dirty && editable) await save.mutateAsync(); };

  /* ---------- fluxo editorial ---------- */
  const transition = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      await flush();
      return api(`/versions/${kind}/${versionId}/transitions`, { method: 'POST', body });
    },
    onSuccess: (_r, body) => {
      setPending(null);
      const msg: Record<string, string> = {
        SUBMIT: 'Enviada para revisão.', APPROVE: 'Aprovada.', REQUEST_CHANGES: 'Alterações pedidas: a versão voltou a ser rascunho.',
        WITHDRAW: 'Voltou a ser rascunho.', SCHEDULE: 'Agendada.', CANCEL_SCHEDULE: 'Agendamento cancelado.', PUBLISH: 'Publicada! O site já mostra esta versão.',
      };
      setNotice(msg[String(body.action)] ?? null);
      refresh();
    },
  });
  const createDraft = useMutation({ mutationFn: () => api(`/items/${kind}/${itemId}/drafts`, { method: 'POST', body: {} }), onSuccess: refresh });
  const discard = useMutation({ mutationFn: () => api(`/versions/${kind}/${versionId}`, { method: 'DELETE' }), onSuccess: () => { st.load(null as never); refresh(); } });

  /* ---------- teclado ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], [role="checkbox"], [role="alertdialog"]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing && editable) { e.preventDefault(); (e.shiftKey ? st.redo : st.undo)(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && st.selected && editable) { e.preventDefault(); st.remove(st.selected); }
      if (e.key === 'Escape' && !typing) st.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st, editable]);

  if (head.isLoading || types.isLoading) return <div style={{ padding: 32 }}>Carregando editor…</div>;
  if (!head.data) return <div style={{ padding: 32 }}><ErrorBox error={head.error} /></div>;
  const h = head.data;
  const wf = workflow.data;
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const siteUrl = (import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321').replace(/\/$/, '');

  return (
    <DragDropProvider onDragEnd={(event) => {
      if (event.canceled || !editable) return;
      const src = event.operation.source?.data as { kind: 'new' | 'move'; type?: string; id?: string } | undefined;
      const tgt = event.operation.target?.data as { parentId: string; index: number } | undefined;
      if (!src || !tgt || tgt.parentId === undefined) return;
      if (src.kind === 'new') { const t = typeMap.get(src.type!); if (t) st.insert(t, tgt.parentId, tgt.index); }
      else if (src.id) st.move(src.id, tgt.parentId, tgt.index);
    }}>
      <div className={css.layout}>
        <div className={css.topbar}>
          <Link to={kind === 'page' ? '/paginas' : '/fragmentos'} className={s.btn.ghost}>← Voltar</Link>
          <strong>{kind === 'page' ? 'Página' : 'Fragmento'} {h.title}</strong>
          {h.published && <Badge tone="ok">publicada v{h.published.versionNumber}</Badge>}
          {summary && versionId && <Badge tone={statusTone(summary.status === 'DRAFT' ? 'DRAFT' : summary.status === 'SCHEDULED' ? 'PENDING' : 'ACTIVE')}>
            {STATUS[summary.status] ?? summary.status} v{summary.versionNumber}{summary.status === 'SCHEDULED' && summary.publishAt ? ` · ${new Date(summary.publishAt).toLocaleString('pt-BR')}` : ''}
          </Badge>}
          <div className={css.segmented} role="group" aria-label="Tamanho de tela">
            {(['xs', 'md', 'lg'] as Breakpoint[]).map((b) => (
              <button key={b} className={css.segment} data-active={st.breakpoint === b} onClick={() => st.setBreakpoint(b)}>{{ xs: 'Celular', md: 'Tablet', lg: 'Desktop' }[b]}</button>
            ))}
          </div>
          {editable && <>
            <Button variant="ghost" onPress={st.undo} isDisabled={!st.past.length} aria-label="Desfazer">↶</Button>
            <Button variant="ghost" onPress={st.redo} isDisabled={!st.future.length} aria-label="Refazer">↷</Button>
          </>}
          <span className={css.status}>{save.isPending ? 'Salvando…' : st.dirty ? 'Alterações não salvas' : editable ? 'Salvo' : ''}</span>
          {kind === 'page' && h.published && h.route && !h.isPattern && <a className={s.btn.ghost} href={siteUrl + h.route} target="_blank" rel="noreferrer">Ver no site ↗</a>}
          <WorkflowButtons status={summary?.status} hasDraft={!!versionId} requireApproval={!!wf?.requireApproval}
            busy={transition.isPending} onAction={(a) => (['REQUEST_CHANGES', 'SCHEDULE', 'EMERGENCY', 'SUBMIT'].includes(a) ? setPending(a as Pending) : transition.mutate({ action: a }))}
            onCreateDraft={() => createDraft.mutate()} onDiscard={() => { ask('Descartar este rascunho?', () => discard.mutate(), { action: 'Descartar' }); }} />
        </div>

        <aside className={css.left} aria-label="Blocos e estrutura">
          {editable ? <Palette types={types.data ?? []} /> : <p className={s.help}>Esta versão não está em rascunho: a edição está bloqueada.</p>}
          <Outline types={typeMap} />
        </aside>

        <main className={css.stage}>
          <div className={css.stageInner}>
            {pending && <ActionForm pending={pending} busy={transition.isPending} onCancel={() => setPending(null)} onSubmit={(body) => transition.mutate(body)} />}
            {notice && <div className={s.alert.info} style={{ width: '100%' }}>{notice}</div>}
            {conflict && <div className={s.alert.error}>Outra pessoa salvou esta versão. <Button variant="ghost" onPress={() => { save.reset(); void version.refetch(); }}>Recarregar</Button></div>}
            {!conflict && <ErrorBox error={save.error ?? transition.error ?? createDraft.error ?? discard.error} />}
            {save.isError && !conflict && <Button onPress={() => { save.reset(); }}>Tentar salvar de novo</Button>}
            {!versionId && <div className={s.alert.info} style={{ width: '100%' }}>Mostrando a versão publicada. Para alterar, clique em “Criar rascunho”.</div>}
            {viewId ? <Canvas types={typeMap} locale={locale} /> : <p>Nenhuma versão.</p>}
          </div>
        </main>

        <aside className={css.right} aria-label="Propriedades">
          <div className={css.tabs} role="tablist">
            {([['block', 'Bloco'], ['item', kind === 'page' ? 'Página' : 'Fragmento'], ['review', 'Revisão'], ['versions', 'Versões']] as const).map(([k, label]) => (
              <button key={k} role="tab" className={css.tab} data-active={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          <fieldset disabled={!editable && (tab === 'block' || tab === 'item')} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            {tab === 'block' && <BlockInspector types={typeMap} sources={sources.data ?? []} />}
            {tab === 'item' && (kind === 'page'
              ? <PageSettings pageId={itemId} route={h.route} isPattern={h.isPattern} locale={locale} editable={editable} onRouteChanged={refresh} />
              : <FragmentSettings fragment={h.fragment!} onSaved={refresh} />)}
          </fieldset>
          {tab === 'review' && versionId && <ReviewPanel kind={kind} versionId={versionId} types={typeMap} />}
          {tab === 'review' && !versionId && <p className={s.help}>Sem versão aberta.</p>}
          {tab === 'versions' && <VersionsPanel kind={kind} itemId={itemId} onRestored={refresh} />}
        </aside>
      </div>
    </DragDropProvider>
  );
}

/* ------------------------------------------------------------------ botões do fluxo */

function WorkflowButtons(p: {
  status?: string; hasDraft: boolean; requireApproval: boolean; busy: boolean;
  onAction: (a: string) => void; onCreateDraft: () => void; onDiscard: () => void;
}) {
  if (!p.hasDraft) return <Button variant="primary" onPress={p.onCreateDraft}>Criar rascunho</Button>;
  const b = (label: string, action: string, variant: 'primary' | 'secondary' | 'danger' | 'ghost' = 'secondary') =>
    <Button key={action} variant={variant} isDisabled={p.busy} onPress={() => p.onAction(action)}>{label}</Button>;
  switch (p.status) {
    case 'DRAFT':
      return <>
        {p.requireApproval ? b('Enviar para revisão', 'SUBMIT', 'primary') : b('Enviar para revisão', 'SUBMIT')}
        {b('Agendar…', 'SCHEDULE')}
        {p.requireApproval ? b('Publicação emergencial…', 'EMERGENCY', 'danger') : b('Publicar', 'PUBLISH', 'primary')}
        <Button variant="ghost" onPress={p.onDiscard}>Descartar</Button>
      </>;
    case 'IN_REVIEW':
      return <>{b('Retirar da revisão', 'WITHDRAW', 'ghost')}{b('Pedir alterações…', 'REQUEST_CHANGES', 'danger')}{b('Aprovar', 'APPROVE', 'primary')}</>;
    case 'APPROVED':
      return <>{b('Voltar a editar', 'WITHDRAW', 'ghost')}{b('Agendar…', 'SCHEDULE')}{b('Publicar', 'PUBLISH', 'primary')}</>;
    case 'SCHEDULED':
      return <>{b('Cancelar agendamento', 'CANCEL_SCHEDULE')}{b('Publicar agora', 'PUBLISH', 'primary')}</>;
    default:
      return null;
  }
}

function ActionForm({ pending, busy, onCancel, onSubmit }: { pending: Exclude<Pending, null>; busy: boolean; onCancel: () => void; onSubmit: (b: Record<string, unknown>) => void }) {
  const [text, setText] = useState('');
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [at, setAt] = useState(local(new Date(Date.now() + 3600_000)));
  const [until, setUntil] = useState('');
  const conf = {
    SUBMIT: { title: 'Enviar para revisão', label: 'O que mudou (opcional)', need: false },
    REQUEST_CHANGES: { title: 'Pedir alterações', label: 'O que precisa mudar', need: true },
    EMERGENCY: { title: 'Publicação emergencial (sem aprovação)', label: 'Justificativa (fica na auditoria)', need: true },
    SCHEDULE: { title: 'Agendar publicação', label: '', need: false },
  }[pending];
  return (
    <form className={s.card} style={{ width: 'min(720px, 100%)' }} onSubmit={(e) => {
      e.preventDefault();
      if (pending === 'SUBMIT') onSubmit({ action: 'SUBMIT', changeNote: text });
      if (pending === 'REQUEST_CHANGES') onSubmit({ action: 'REQUEST_CHANGES', comment: text });
      if (pending === 'EMERGENCY') onSubmit({ action: 'PUBLISH', emergency: true, emergencyReason: text });
      if (pending === 'SCHEDULE') onSubmit({ action: 'SCHEDULE', publishAt: new Date(at).toISOString(), unpublishAt: until ? new Date(until).toISOString() : undefined });
    }}>
      <strong>{conf.title}</strong>
      {pending === 'SCHEDULE' ? (
        <div className={s.grid}>
          <Field label="Publicar em" type="datetime-local" value={at} onChange={setAt} isRequired />
          <Field label="Retirar do ar em (opcional)" type="datetime-local" value={until} onChange={setUntil} />
        </div>
      ) : <Field label={conf.label} multiline value={text} onChange={setText} isRequired={conf.need} />}
      <div className={s.row}>
        <Button type="submit" variant="primary" isDisabled={busy || (conf.need && !text.trim())}>Confirmar</Button>
        <Button variant="ghost" onPress={onCancel}>Cancelar</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ configurações do item */

function PageSettings({ pageId, route, isPattern, locale, editable, onRouteChanged }: {
  pageId: string; route?: string; isPattern?: boolean; locale: string; editable: boolean; onRouteChanged: () => void;
}) {
  const doc = useEditor((st) => st.doc);
  const change = useEditor((st) => st.change);
  const [slug, setSlug] = useState(route ?? '');
  const [redirect, setRedirect] = useState(true);
  const setRoute = useMutation({
    mutationFn: () => api(`/pages/${pageId}/routes/default`, { method: 'PUT', body: { slug: slug.startsWith('/') ? slug : `/${slug}`, createRedirect: redirect } }),
    onSuccess: onRouteChanged,
  });
  if (!doc) return null;
  const f = doc.locales[locale] ?? { title: '' };
  const set = (k: 'title' | 'metaTitle' | 'metaDescription', v: string) => change((d) => { d.locales[locale] = { ...d.locales[locale], [k]: v }; });
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className={css.sectionTitle}>Título e SEO ({locale})</div>
      <Field label="Título da página" value={f.title} isRequired onChange={(v) => set('title', v)} isDisabled={!editable} />
      <Field label="Título para buscadores" value={f.metaTitle ?? ''} onChange={(v) => set('metaTitle', v)} isDisabled={!editable} />
      <Field label="Descrição para buscadores" multiline value={f.metaDescription ?? ''} onChange={(v) => set('metaDescription', v)} isDisabled={!editable} />
      <div className={css.sectionTitle}>Endereço</div>
      {route === '/' ? <span className={s.help}>A página inicial não muda de endereço.</span> : (
        <fieldset disabled={false} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 }}>
          <Field label="Caminho" value={slug} onChange={setSlug} description={isPattern ? 'Rota com parâmetro (ex.: /cursos/:slug).' : 'Subpáginas acompanham o novo prefixo.'} />
          <Check isSelected={redirect} onChange={setRedirect}>Criar redirect 301 do endereço antigo</Check>
          <div><Button onPress={() => setRoute.mutate()} isDisabled={!slug || slug === route || setRoute.isPending}>Mudar endereço</Button></div>
          <ErrorBox error={setRoute.error} />
        </fieldset>
      )}
    </div>
  );
}

function FragmentSettings({ fragment, onSaved }: { fragment: Fragment; onSaved: () => void }) {
  const pl = fragment.attributes?.placement ?? {};
  const [name, setName] = useState(fragment.name);
  const [slot, setSlot] = useState(pl.slot ?? 'none');
  const [scope, setScope] = useState(pl.scope ?? 'ALL');
  const [prefixes, setPrefixes] = useState((pl.prefixes ?? []).join(', '));
  const save = useMutation({
    mutationFn: () => api(`/content/fragment/${fragment.id}`, { method: 'PATCH', body: {
      name, rowVersion: fragment.rowVersion,
      attributes: { placement: { slot, scope, prefixes: prefixes.split(',').map((x) => x.trim()).filter(Boolean) } },
    } }),
    onSuccess: onSaved,
  });
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className={s.help}>Nome e posição valem na hora (não dependem de publicar). O conteúdo segue o fluxo de versões.</p>
      <Field label="Nome" value={name} onChange={setName} />
      <SelectField label="Onde aparece" value={slot} onChange={setSlot}
        options={[{ value: 'header', label: 'Cabeçalho do site' }, { value: 'footer', label: 'Rodapé do site' }, { value: 'none', label: 'Só onde for inserido (bloco Fragmento)' }]} />
      {slot !== 'none' && <SelectField label="Em quais páginas" value={scope} onChange={setScope}
        options={[{ value: 'ALL', label: 'Todas' }, { value: 'PREFIX', label: 'Só nos caminhos abaixo' }]} />}
      {slot !== 'none' && scope === 'PREFIX' && <Field label="Caminhos (separados por vírgula)" value={prefixes} onChange={setPrefixes} description="Ex.: /cursos, /blog" />}
      <div><Button onPress={() => save.mutate()} isDisabled={save.isPending}>Salvar</Button></div>
      <span className={s.help}>Código para o bloco Fragmento: <code>{fragment.code}</code></span>
      <ErrorBox error={save.error} />
    </div>
  );
}

export { ROOT };
