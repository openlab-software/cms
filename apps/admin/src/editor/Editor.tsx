import { DragDropProvider } from '@dnd-kit/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useBlocker, useNavigate, useParams } from '@tanstack/react-router';
import { ArrowLeft, Eye, Monitor, PanelLeft, PanelRight, Redo2, Smartphone, Tablet, TriangleAlert, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  api, ApiError, type BlockType, type DataSource, type Fragment, type Page, type Version, type VersionSummary, type Workflow,
} from '../lib/api';
import { ask, Button, Check, ErrorBox, Field, FormDialog, IconButton, s, Segmented, SelectField, Tabs } from '../ui/components';
import { Canvas } from './Canvas';
import * as css from './editor.css';
import { BlockInspector, Outline, Palette, ReviewPanel, STATUS, VersionsPanel } from './Panels';
import { Stage } from './Stage';
import { useEditor, type Breakpoint, type Kind } from './store';
import { WorkflowActions, ZoomMenu } from './Toolbar';

type Head = { id: string; title: string; route?: string; isPattern?: boolean; draft: VersionSummary | null; published: VersionSummary | null; fragment?: Fragment };
type Pending = null | 'REQUEST_CHANGES' | 'SCHEDULE' | 'EMERGENCY' | 'SUBMIT';
const DEVICES = [
  { value: 'xs', label: 'Celular', icon: Smartphone }, { value: 'md', label: 'Tablet', icon: Tablet }, { value: 'lg', label: 'Desktop', icon: Monitor },
] as const satisfies readonly { value: Breakpoint; label: string; icon: unknown }[];
/** Mesmo corte de editor.css.ts: abaixo dele os painéis são gavetas e só um fica aberto por vez. */
const isNarrow = () => window.matchMedia('(max-width: 1100px)').matches;

/**
 * Editor visual (páginas e fragmentos), em tela cheia: barra no topo, blocos e estrutura à esquerda, canvas no centro
 * (arrastar e soltar com @dnd-kit/react, layout com @cms/layout-engine) e propriedades à direita. Salva sozinho (JSON Patch com rowVersion)
 * e conduz o fluxo editorial: enviar para revisão, aprovar, pedir alterações, agendar e publicar.
 */
export function Editor() {
  const { kind, itemId } = useParams({ from: '/editor/$kind/$itemId' }) as { kind: Kind; itemId: string };
  const qc = useQueryClient();
  const navigate = useNavigate();
  const st = useEditor();
  const [tab, setTab] = useState<'block' | 'item' | 'review' | 'versions'>('block');
  const [leftTab, setLeftTab] = useState<'blocks' | 'outline'>('blocks');
  const [panels, setPanels] = useState(() => ({ left: !isNarrow(), right: !isNarrow() }));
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
      const doc = useEditor.getState().doc!; // o store é imutável: se mudar durante o envio, a referência é outra
      const ops = [{ op: 'replace', path: '/tree', value: doc.tree }, ...(kind === 'page' ? [{ op: 'replace', path: '/locales', value: doc.locales }] : [])];
      const r = await api<{ rowVersion: number; issues: { message: string }[] }>(`/versions/${kind}/${versionId}`, { method: 'PATCH', body: { rowVersion: rowVersion.current, operations: ops } });
      rowVersion.current = r.rowVersion;
      if (useEditor.getState().doc === doc) useEditor.getState().markSaved();
      return r;
    },
    onSuccess: (r) => setNotice(r.issues.length ? `Avisos: ${r.issues.map((i) => i.message).join('; ')}` : null),
  });
  const inFlight = useRef<Promise<unknown> | null>(null);
  /** Um envio por vez: dois com o mesmo rowVersion dariam conflito. */
  const saveNow = () => (inFlight.current ??= save.mutateAsync().finally(() => { inFlight.current = null; }));
  useEffect(() => {
    if (!st.dirty || !editable || save.isPending || save.isError) return;
    const h = setTimeout(() => { saveNow().catch(() => { /* o erro aparece na faixa de mensagens */ }); }, 1200);
    return () => clearTimeout(h);
  }, [st.doc, st.dirty, editable, save.isPending, save.isError]); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = async () => {
    if (inFlight.current) await inFlight.current;
    if (useEditor.getState().dirty && editable) await saveNow();
  };
  // Sair do editor salva o que falta; se não der, pergunta antes de perder as alterações.
  const leaving = useRef(false);
  const back = kind === 'page' ? '/paginas' : '/fragmentos';
  useBlocker({
    enableBeforeUnload: () => useEditor.getState().dirty && editable,
    shouldBlockFn: async () => {
      if (leaving.current) return false;
      try { await flush(); return false; } catch {
        ask('Não foi possível salvar. Sair mesmo assim?', () => { leaving.current = true; void navigate({ to: back }); }, { action: 'Sair sem salvar', detail: 'As últimas alterações serão perdidas.' });
        return true;
      }
    },
  });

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
      if (e.key === 'Escape' && !typing) { st.select(null); if (isNarrow()) setPanels({ left: false, right: false }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st, editable]);

  /* ---------- painéis ---------- */
  const toggle = (side: 'left' | 'right') => setPanels((p) => (isNarrow() ? { left: false, right: false, [side]: !p[side] } : { ...p, [side]: !p[side] }));
  // Selecionar um bloco traz as propriedades dele; na aba Revisão a seleção serve ao comentário, então ela fica.
  useEffect(() => { if (st.selected) setTab((t) => (t === 'review' ? t : 'block')); }, [st.selected]);

  if (head.isLoading || types.isLoading) return <main className={s.main} role="status">Carregando editor…</main>;
  if (!head.data) return <main className={s.main}><ErrorBox error={head.error} /><div><Button onPress={() => void navigate({ to: back })}>Voltar</Button></div></main>;
  const h = head.data;
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const actionError = transition.error ?? createDraft.error ?? discard.error;
  const kindLabel = kind === 'page' ? 'Página' : 'Fragmento';
  const title = (kind === 'page' && st.doc?.locales[locale]?.title) || h.title || kindLabel;
  const meta = [
    kind === 'page' && title !== h.title ? h.title : kindLabel,
    summary ? `${STATUS[summary.status] ?? summary.status} v${summary.versionNumber}` : '',
    summary?.status === 'SCHEDULED' && summary.publishAt ? new Date(summary.publishAt).toLocaleString('pt-BR') : '',
    versionId && h.published ? `no ar: v${h.published.versionNumber}` : '',
  ].filter(Boolean).join(' · ');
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
        <header className={css.topbar}>
          <div className={css.zoneStart}>
            <IconButton icon={ArrowLeft} label={kind === 'page' ? 'Voltar para Páginas' : 'Voltar para Fragmentos'} onPress={() => void navigate({ to: back })} />
            <IconButton icon={PanelLeft} label={panels.left ? 'Esconder blocos' : 'Mostrar blocos'} pressed={panels.left} onPress={() => toggle('left')} />
            <div className={css.docTitle}>
              <h1 title={title}>{title}</h1>
              <span className={css.docMeta}>{meta}</span>
            </div>
          </div>
          <div className={css.zoneCenter}>
            <Segmented label="Tamanho de tela" value={st.breakpoint} onChange={st.setBreakpoint} items={DEVICES} />
            <ZoomMenu />
            {editable && <>
              <span className={css.divider} aria-hidden />
              <div className={css.actions}>
                <IconButton icon={Undo2} label="Desfazer" shortcut="Ctrl+Z" isDisabled={!st.past.length} onPress={st.undo} />
                <IconButton icon={Redo2} label="Refazer" shortcut="Ctrl+Shift+Z" isDisabled={!st.future.length} onPress={st.redo} />
              </div>
            </>}
          </div>
          <div className={css.zoneEnd}>
            {editable && <span className={css.status} role="status" data-error={save.isError}>{save.isError ? 'Não salvo' : save.isPending ? 'Salvando…' : st.dirty ? 'Alterações não salvas' : 'Salvo'}</span>}
            <WorkflowActions status={summary?.status} hasDraft={!!versionId} requireApproval={!!workflow.data?.requireApproval} busy={transition.isPending || createDraft.isPending || discard.isPending}
              siteHref={kind === 'page' && h.published && h.route && !h.isPattern ? siteUrl + h.route : undefined}
              onAction={(a) => (['REQUEST_CHANGES', 'SCHEDULE', 'EMERGENCY', 'SUBMIT'].includes(a) ? setPending(a as Pending) : transition.mutate({ action: a }))}
              onCreateDraft={() => createDraft.mutate()} onDiscard={() => ask('Descartar este rascunho?', () => discard.mutate(), { action: 'Descartar' })} />
            <IconButton icon={PanelRight} label={panels.right ? 'Esconder propriedades' : 'Mostrar propriedades'} pressed={panels.right} onPress={() => toggle('right')} />
          </div>
        </header>

        <div className={css.messages}>
          {!versionId && viewId && <Message icon={Eye}>Mostrando a versão publicada. Para alterar, clique em “Criar rascunho”.</Message>}
          {versionId && summary && summary.status !== 'DRAFT' && <Message icon={Eye}>{LOCKED[summary.status] ?? 'Esta versão não está em rascunho: a edição está bloqueada.'}</Message>}
          {notice && <Message onClose={() => setNotice(null)}>{notice}</Message>}
          {conflict && <Message tone="error" action={<Button onPress={() => { save.reset(); void version.refetch(); }}>Recarregar</Button>}>Outra pessoa salvou esta versão. Recarregue para continuar; as suas últimas alterações serão substituídas.</Message>}
          {save.isError && !conflict && <Message tone="error" action={<Button onPress={() => { save.reset(); }}>Tentar salvar de novo</Button>}>{errorText(save.error)}</Message>}
          {actionError && !pending && <Message tone="error" onClose={() => { transition.reset(); createDraft.reset(); discard.reset(); }}>{errorText(actionError)}</Message>}
          {version.error && <Message tone="error" action={<Button onPress={() => void version.refetch()}>Tentar de novo</Button>}>{errorText(version.error)}</Message>}
        </div>

        <aside className={css.left} aria-label="Blocos e estrutura" hidden={!panels.left}>
          <Tabs label="Painel esquerdo" value={leftTab} onChange={setLeftTab} panelId="painel-esquerdo" items={[['blocks', 'Blocos'], ['outline', 'Estrutura']]} />
          <div className={css.panelBody} id="painel-esquerdo" role="tabpanel" aria-label={leftTab === 'blocks' ? 'Blocos' : 'Estrutura'}>
            {leftTab === 'outline' ? <Outline types={typeMap} />
              : editable ? <Palette types={types.data ?? []} onAdded={() => { if (isNarrow()) setPanels({ left: false, right: false }); }} />
                : <p className={s.help}>{versionId ? 'A edição está bloqueada nesta etapa.' : 'Crie um rascunho para adicionar blocos.'}</p>}
          </div>
        </aside>

        <Stage>
          {viewId ? <Canvas types={typeMap} locale={locale} editable={editable} /> : <p>Nenhuma versão.</p>}
        </Stage>

        <aside className={css.right} aria-label="Propriedades" hidden={!panels.right}>
          <Tabs label="Painel direito" value={tab} onChange={setTab} panelId="painel-direito"
            items={[['block', 'Bloco'], ['item', kindLabel], ['review', 'Revisão'], ['versions', 'Versões']]} />
          <div className={css.panelBody} id="painel-direito" role="tabpanel" aria-label={{ block: 'Bloco', item: kindLabel, review: 'Revisão', versions: 'Versões' }[tab]}>
            <fieldset disabled={!editable && (tab === 'block' || tab === 'item')} className={css.plainFieldset}>
              {tab === 'block' && <BlockInspector types={typeMap} sources={sources.data ?? []} editable={editable} />}
              {tab === 'item' && (kind === 'page'
                ? <PageSettings pageId={itemId} route={h.route} isPattern={h.isPattern} locale={locale} editable={editable} onRouteChanged={refresh} />
                : <FragmentSettings fragment={h.fragment!} onSaved={refresh} />)}
            </fieldset>
            {tab === 'review' && versionId && <ReviewPanel kind={kind} versionId={versionId} types={typeMap} />}
            {tab === 'review' && !versionId && <p className={s.help}>Sem versão aberta.</p>}
            {tab === 'versions' && <VersionsPanel kind={kind} itemId={itemId} onRestored={refresh} />}
          </div>
        </aside>

        {pending && <ActionForm key={pending} pending={pending} busy={transition.isPending} error={transition.error} onCancel={() => { setPending(null); transition.reset(); }} onSubmit={(body) => transition.mutate(body)} />}
      </div>
    </DragDropProvider>
  );
}

const LOCKED: Record<string, string> = {
  IN_REVIEW: 'Em revisão: a edição está bloqueada até a versão ser aprovada ou voltar a ser rascunho.',
  APPROVED: 'Aprovada: para mudar algo, volte a editar (a aprovação é desfeita).',
  SCHEDULED: 'Agendada: para mudar algo, cancele o agendamento.',
};
const errorText = (e: unknown) => (e instanceof ApiError ? `${e.title}: ${e.message}` : (e as Error).message);

function Message({ tone = 'info', icon, action, onClose, children }: { tone?: 'info' | 'error'; icon?: typeof Eye; action?: ReactNode; onClose?: () => void; children: ReactNode }) {
  const Icon = icon ?? (tone === 'error' ? TriangleAlert : undefined);
  return (
    <div className={css.message} data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      {Icon && <Icon size={16} aria-hidden />}
      <span className={css.messageText}>{children}</span>
      {action}
      {onClose && <IconButton icon={X} label="Fechar mensagem" onPress={onClose} />}
    </div>
  );
}

function ActionForm({ pending, busy, error, onCancel, onSubmit }: { pending: Exclude<Pending, null>; busy: boolean; error: unknown; onCancel: () => void; onSubmit: (b: Record<string, unknown>) => void }) {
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
    <FormDialog title={conf.title} onClose={onCancel}>
    <form className={css.stack} onSubmit={(e) => {
      e.preventDefault();
      if (pending === 'SUBMIT') onSubmit({ action: 'SUBMIT', changeNote: text });
      if (pending === 'REQUEST_CHANGES') onSubmit({ action: 'REQUEST_CHANGES', comment: text });
      if (pending === 'EMERGENCY') onSubmit({ action: 'PUBLISH', emergency: true, emergencyReason: text });
      if (pending === 'SCHEDULE') onSubmit({ action: 'SCHEDULE', publishAt: new Date(at).toISOString(), unpublishAt: until ? new Date(until).toISOString() : undefined });
    }}>
      {pending === 'SCHEDULE' ? (
        <div className={css.stack}>
          <Field label="Publicar em" type="datetime-local" value={at} onChange={setAt} isRequired />
          <Field label="Retirar do ar em (opcional)" type="datetime-local" value={until} onChange={setUntil} />
        </div>
      ) : <Field label={conf.label} multiline value={text} onChange={setText} isRequired={conf.need} />}
      <ErrorBox error={error} />
      <div className={s.row}>
        <Button type="submit" variant="primary" isDisabled={busy || (conf.need && !text.trim())}>Confirmar</Button>
        <Button variant="ghost" onPress={onCancel}>Cancelar</Button>
      </div>
    </form>
    </FormDialog>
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
    <div className={css.stack}>
      <h2 className={css.sectionTitle}>Título e SEO ({locale})</h2>
      <Field label="Título da página" value={f.title} isRequired onChange={(v) => set('title', v)} isDisabled={!editable} />
      <Field label="Título para buscadores" value={f.metaTitle ?? ''} onChange={(v) => set('metaTitle', v)} isDisabled={!editable} />
      <Field label="Descrição para buscadores" multiline value={f.metaDescription ?? ''} onChange={(v) => set('metaDescription', v)} isDisabled={!editable} />
      <h2 className={css.sectionTitle}>Endereço</h2>
      {route === '/' ? <span className={s.help}>A página inicial não muda de endereço.</span> : (
        <fieldset disabled={false} className={`${css.plainFieldset} ${css.stack}`}>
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
    <div className={css.stack}>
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
