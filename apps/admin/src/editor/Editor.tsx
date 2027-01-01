import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useBlocker, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import {
  ArrowLeft,
  Eye,
  PanelLeft,
  PanelRight,
  Redo2,
  Search,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  api,
  ApiError,
  type BlockType,
  type DataSource,
  type Fragment,
  type Page,
  type Version,
  type VersionSummary,
  type Workflow,
} from '@/lib/api';
import { siteUrl } from '@/lib/content';
import { can, useRetryAfterSignIn } from '@/lib/session';
import {
  ask,
  Button,
  ErrorBox,
  Field,
  FormDialog,
  IconButton,
  styles,
  Segmented,
  Tabs,
} from '@/ui/components';
import { ChoiceField, OptionField, ToggleField } from '@/ui/fields';
import { AddressField, PathsField, splitPath } from '@/ui/pickers';
import { ActionSearch, ShortcutsDialog } from './ActionSearch';
import { BlockMenu } from './BlockMenu';
import { Canvas } from './Canvas';
import { CommandScopeProvider, spellKeys, type CommandScope } from './commands';
import { DragLayer } from './DragLayer';
import * as css from './editor.css';
import {
  BlockInspector,
  insertable,
  Outline,
  Palette,
  ReviewPanel,
  STATUS,
  VersionsPanel,
} from './Panels';
import { PathBar } from './PathBar';
import { DEVICES } from './responsive';
import { Stage } from './Stage';
import { useEditor, type Kind } from './store';
import { WorkflowActions, ZoomMenu } from './Toolbar';
import { useShortcuts } from './useShortcuts';

type Head = {
  id: string;
  title: string;
  route?: string;
  isPattern?: boolean;
  draft: VersionSummary | null;
  published: VersionSummary | null;
  fragment?: Fragment;
};
type Pending = null | 'REQUEST_CHANGES' | 'SCHEDULE' | 'EMERGENCY' | 'SUBMIT';
/**
 * Mesmo corte de editor.css.ts: abaixo dele os painéis são gavetas e só um fica aberto
 * por vez.
 */
const isNarrow = () => window.matchMedia('(max-width: 1100px)').matches;

/**
 * Editor visual (páginas e fragmentos), em tela cheia: barra no topo, blocos e estrutura
 * à esquerda, canvas no centro (arrastar e soltar em DragLayer.tsx, layout com
 * @cms/layout-engine) e propriedades à direita.
 * Salva sozinho (JSON Patch com rowVersion) e conduz o fluxo editorial: enviar para
 * revisão, aprovar, pedir alterações, agendar e publicar.
 */
export function Editor() {
  const { kind, itemId } = useParams({ from: '/editor/$kind/$itemId' }) as {
    kind: Kind;
    itemId: string;
  };
  // da página para o cabeçalho dela a rota é a mesma: cada item começa do zero
  return <ItemEditor key={`${kind}/${itemId}`} kind={kind} itemId={itemId} />;
}

function ItemEditor({ kind, itemId }: { kind: Kind; itemId: string }) {
  /** Página de onde a pessoa abriu este fragmento. */
  const { page: fromPage } = useSearch({ strict: false }) as {
    page?: string;
  };
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const editor = useEditor();
  const [tab, setTab] = useState<'block' | 'item' | 'review' | 'versions'>('block');
  const [leftTab, setLeftTab] = useState<'blocks' | 'outline'>('blocks');
  const [panels, setPanels] = useState(() => ({ left: !isNarrow(), right: !isNarrow() }));
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const head = useQuery({
    queryKey: ['head', kind, itemId],
    queryFn: async (): Promise<Head> => {
      if (kind === 'page') {
        const page = await api<Page & { title?: string }>(`/pages/${itemId}`);
        return {
          id: page.id,
          title: page.routes[0]?.fullPath ?? '',
          route: page.routes[0]?.fullPath,
          isPattern: page.routes[0]?.isPattern,
          draft: page.draftVersion,
          published: page.publishedVersion,
        };
      }
      const fragment = await api<Fragment>(`/content/fragment/${itemId}`);
      return {
        id: fragment.id,
        title: fragment.name,
        draft: fragment.draftVersion,
        published: fragment.publishedVersion,
        fragment,
      };
    },
  });
  const types = useQuery({
    queryKey: ['block-types'],
    queryFn: () => api<BlockType[]>('/block-types'),
  });
  const sources = useQuery({
    queryKey: ['data-sources'],
    queryFn: () => api<DataSource[]>('/data-sources'),
  });
  const workflow = useQuery({
    queryKey: ['workflow', kind],
    queryFn: () => api<Workflow>(`/workflows/${kind}`),
  });
  // versão aberta: a única editável e a que recebe as ações
  const versionId = head.data?.draft?.id;
  // sem rascunho, mostra a publicada (somente leitura)
  const viewId = versionId ?? head.data?.published?.id;
  const version = useQuery({
    queryKey: ['version', kind, viewId],
    enabled: !!viewId,
    queryFn: () => api<Version>(`/versions/${kind}/${viewId}`),
    // o salvamento automático não atualiza o cache: ao voltar, busca de novo
    gcTime: 0,
  });
  const summary = version.data?.summary;
  const rowVersion = useRef(0);
  const typeMap = useMemo(
    () => new Map((types.data ?? []).map((blockType) => [blockType.code, blockType])),
    [types.data],
  );
  const editable = !!versionId && summary?.status === 'DRAFT' && can('EDITOR');
  // endereço, nome e posição valem na hora: no que está no ar, só Publicador
  const canChangeNow = can(head.data?.published ? 'PUBLISHER' : 'EDITOR');
  const locale = Object.keys(editor.doc?.locales ?? {})[0] ?? 'pt-BR';

  useEffect(() => {
    if (version.data) {
      editor.load(structuredClone(version.data.document));
      rowVersion.current = version.data.summary.rowVersion;
    }
  }, [version.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      useEditor.getState().load(null as never);
      useEditor.getState().select(null);
    },
    [],
  );

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['head', kind, itemId] });
    void queryClient.invalidateQueries({ queryKey: ['version', kind] });
    void queryClient.invalidateQueries({ queryKey: ['review'] });
    void queryClient.invalidateQueries({ queryKey: ['versions', kind, itemId] });
    void queryClient.invalidateQueries({
      queryKey: [kind === 'page' ? 'pages' : 'fragments'],
    });
    void queryClient.invalidateQueries({ queryKey: ['reviews'] });
  }, [queryClient, kind, itemId]);

  /* ---------- salvar (autosave) ---------- */
  const save = useMutation({
    mutationFn: async () => {
      // o store é imutável: se mudar durante o envio, a referência é outra
      const doc = useEditor.getState().doc!;
      const operations = [
        { op: 'replace', path: '/tree', value: doc.tree },
        ...(kind === 'page'
          ? [{ op: 'replace', path: '/locales', value: doc.locales }]
          : []),
      ];
      const result = await api<{ rowVersion: number; issues: { message: string }[] }>(
        `/versions/${kind}/${versionId}`,
        { method: 'PATCH', body: { rowVersion: rowVersion.current, operations } },
      );
      rowVersion.current = result.rowVersion;
      if (useEditor.getState().doc === doc) useEditor.getState().markSaved();
      return result;
    },
    onSuccess: (result) =>
      setNotice(
        result.issues.length
          ? `Avisos: ${result.issues.map((issue) => issue.message).join('; ')}`
          : null,
      ),
  });
  useRetryAfterSignIn(save.reset);
  const inFlight = useRef<Promise<unknown> | null>(null);
  /** Um envio por vez: dois com o mesmo rowVersion dariam conflito. */
  const saveNow = () =>
    (inFlight.current ??= save.mutateAsync().finally(() => {
      inFlight.current = null;
    }));
  useEffect(() => {
    if (!editor.dirty || !editable || save.isPending || save.isError) return;
    const timer = setTimeout(() => {
      saveNow().catch(() => {
        /* o erro aparece na faixa de mensagens */
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.doc, editor.dirty, editable, save.isPending, save.isError]);

  const flush = async () => {
    if (inFlight.current) await inFlight.current;
    if (useEditor.getState().dirty && editable) await saveNow();
  };
  // Sair do editor salva o que falta; se não der, pergunta antes de perder as alterações.
  const leaving = useRef(false);
  const goBack = () =>
    void (fromPage
      ? navigate({
          to: '/editor/$kind/$itemId',
          params: { kind: 'page', itemId: fromPage },
        })
      : navigate({ to: kind === 'page' ? '/paginas' : '/fragmentos' }));
  useBlocker({
    enableBeforeUnload: () => useEditor.getState().dirty && editable,
    shouldBlockFn: async () => {
      if (leaving.current) return false;
      try {
        await flush();
        return false;
      } catch {
        ask(
          'Não foi possível salvar. Sair mesmo assim?',
          () => {
            leaving.current = true;
            goBack();
          },
          { action: 'Sair sem salvar', detail: 'As últimas alterações serão perdidas.' },
        );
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
    onSuccess: (_result, body) => {
      setPending(null);
      const message: Record<string, string> = {
        SUBMIT: 'Enviada para revisão.',
        APPROVE: 'Aprovada.',
        REQUEST_CHANGES: 'Alterações pedidas: a versão voltou a ser rascunho.',
        WITHDRAW: 'Voltou a ser rascunho.',
        SCHEDULE: 'Agendada.',
        CANCEL_SCHEDULE: 'Agendamento cancelado.',
        PUBLISH: 'Publicada! O site já mostra esta versão.',
      };
      setNotice(message[String(body.action)] ?? null);
      refresh();
    },
  });
  const createDraft = useMutation({
    mutationFn: () =>
      api(`/items/${kind}/${itemId}/drafts`, { method: 'POST', body: {} }),
    onSuccess: refresh,
  });
  const discard = useMutation({
    mutationFn: () => api(`/versions/${kind}/${versionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      editor.load(null as never);
      refresh();
    },
  });

  /* ---------- teclado ---------- */
  const [dialog, setDialog] = useState<null | 'actions' | 'shortcuts'>(null);
  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => {
    if (save.isError) save.reset();
    flush().catch(() => {
      /* o erro aparece na faixa de mensagens */
    });
  };
  const scope = useMemo<CommandScope>(
    () => ({
      types: typeMap,
      editable,
      togglePanels: () =>
        setPanels(({ left, right }) => {
          const isOpen = left || right;
          return { left: !isOpen, right: !isOpen && !isNarrow() };
        }),
      saveNow: () => saveRef.current(),
      openActions: () => setDialog('actions'),
      openShortcuts: () => setDialog('shortcuts'),
    }),
    [typeMap, editable],
  );
  const closeDrawers = useCallback(() => {
    if (isNarrow()) setPanels({ left: false, right: false });
  }, []);
  useShortcuts(scope, closeDrawers);

  /* ---------- painéis ---------- */
  const toggle = (side: 'left' | 'right') =>
    setPanels((current) =>
      isNarrow()
        ? { left: false, right: false, [side]: !current[side] }
        : { ...current, [side]: !current[side] },
    );
  // Selecionar um bloco traz as propriedades dele; na aba Revisão a seleção serve ao
  // comentário, então ela fica.
  useEffect(() => {
    if (editor.selected)
      setTab((blockType) => (blockType === 'review' ? blockType : 'block'));
  }, [editor.selected]);
  // O nome é editado na Estrutura: o menu do canvas abre a aba dela.
  useEffect(() => {
    if (!editor.renaming) return;
    setLeftTab('outline');
    setPanels((current) => ({ left: true, right: current.right && !isNarrow() }));
  }, [editor.renaming]);

  if (head.isLoading || types.isLoading)
    return (
      <main className={styles.main} role="status">
        Carregando editor…
      </main>
    );
  if (!head.data)
    return (
      <main className={styles.main}>
        <ErrorBox error={head.error} />
        <div>
          <Button onPress={goBack}>Voltar</Button>
        </div>
      </main>
    );
  const headData = head.data;
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const actionError = transition.error ?? createDraft.error ?? discard.error;
  const kindLabel = kind === 'page' ? 'Página' : 'Fragmento';
  const title =
    (kind === 'page' && editor.doc?.locales[locale]?.title) ||
    headData.title ||
    kindLabel;
  const meta = [
    kind === 'page' && title !== headData.title ? headData.title : kindLabel,
    summary
      ? `${STATUS[summary.status] ?? summary.status} v${summary.versionNumber}`
      : '',
    summary?.status === 'SCHEDULED' && summary.publishAt
      ? new Date(summary.publishAt).toLocaleString('pt-BR')
      : '',
    versionId && headData.published ? `no ar: v${headData.published.versionNumber}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <CommandScopeProvider value={scope}>
      <DragLayer
        types={typeMap}
        editable={editable}
        onStart={(data) => {
          // na tela estreita a gaveta cobre o canvas; a Estrutura também recebe blocos
          if (isNarrow() && (data.kind === 'new' || leftTab !== 'outline'))
            setPanels({ left: false, right: false });
        }}
      >
        <div className={css.layout} data-block-drag={editor.dragging || undefined}>
          <p className={css.visuallyHidden} role="status">
            {editor.announcement}
          </p>
          <header className={css.topbar}>
            <div className={css.zoneStart}>
              <IconButton
                icon={ArrowLeft}
                label={
                  fromPage
                    ? 'Voltar para a página'
                    : kind === 'page'
                      ? 'Voltar para Páginas'
                      : 'Voltar para Fragmentos'
                }
                onPress={goBack}
              />
              <IconButton
                icon={PanelLeft}
                label={panels.left ? 'Esconder blocos' : 'Mostrar blocos'}
                pressed={panels.left}
                onPress={() => toggle('left')}
              />
              <div className={css.docTitle}>
                <h1 title={title}>{title}</h1>
                <span className={css.docMeta}>{meta}</span>
              </div>
            </div>
            <div className={css.zoneCenter}>
              <Segmented
                label="Tamanho de tela"
                value={editor.breakpoint}
                onChange={editor.setBreakpoint}
                items={DEVICES}
              />
              <ZoomMenu />
              <IconButton
                icon={Search}
                label="Buscar blocos e ações"
                shortcut={spellKeys('Mod+K')}
                onPress={scope.openActions}
              />
              {editable && (
                <>
                  <span className={css.divider} aria-hidden />
                  <div className={css.actions}>
                    <IconButton
                      icon={Undo2}
                      label="Desfazer"
                      shortcut={spellKeys('Mod+Z')}
                      isDisabled={!editor.past.length}
                      onPress={editor.undo}
                    />
                    <IconButton
                      icon={Redo2}
                      label="Refazer"
                      shortcut={spellKeys('Mod+Shift+Z')}
                      isDisabled={!editor.future.length}
                      onPress={editor.redo}
                    />
                  </div>
                </>
              )}
            </div>
            <div className={css.zoneEnd}>
              {editable && (
                <span className={css.status} role="status" data-error={save.isError}>
                  {save.isError
                    ? 'Não salvo'
                    : save.isPending
                      ? 'Salvando…'
                      : editor.dirty
                        ? 'Alterações não salvas'
                        : 'Salvo'}
                </span>
              )}
              <WorkflowActions
                status={summary?.status}
                hasDraft={!!versionId}
                requireApproval={!!workflow.data?.requireApproval}
                busy={transition.isPending || createDraft.isPending || discard.isPending}
                siteHref={
                  kind === 'page' &&
                  headData.published &&
                  headData.route &&
                  !headData.isPattern
                    ? siteUrl() + headData.route
                    : undefined
                }
                onAction={(action) =>
                  ['REQUEST_CHANGES', 'SCHEDULE', 'EMERGENCY', 'SUBMIT'].includes(action)
                    ? setPending(action as Pending)
                    : transition.mutate({ action })
                }
                onCreateDraft={() => createDraft.mutate()}
                onDiscard={() =>
                  ask('Descartar este rascunho?', () => discard.mutate(), {
                    action: 'Descartar',
                  })
                }
              />
              <IconButton
                icon={PanelRight}
                label={panels.right ? 'Esconder propriedades' : 'Mostrar propriedades'}
                pressed={panels.right}
                onPress={() => toggle('right')}
              />
            </div>
          </header>

          <div className={css.messages}>
            {!versionId && viewId && (
              <Message icon={Eye}>
                {can('EDITOR')
                  ? 'Mostrando a versão publicada. Para mudar, clique em ' +
                    '“Criar rascunho”.'
                  : 'Mostrando a versão publicada. O seu papel é só de consulta.'}
              </Message>
            )}
            {versionId && summary && summary.status !== 'DRAFT' && (
              <Message icon={Eye}>
                {LOCKED[summary.status] ??
                  'Esta versão não está em rascunho: a edição está bloqueada.'}
              </Message>
            )}
            {notice && <Message onClose={() => setNotice(null)}>{notice}</Message>}
            {conflict && (
              <Message
                tone="error"
                action={
                  <Button
                    onPress={() => {
                      save.reset();
                      void version.refetch();
                    }}
                  >
                    Recarregar
                  </Button>
                }
              >
                Outra pessoa salvou esta versão. Recarregue para continuar; as suas
                últimas alterações serão substituídas.
              </Message>
            )}
            {save.isError && !conflict && (
              <Message
                tone="error"
                action={
                  <Button
                    onPress={() => {
                      save.reset();
                    }}
                  >
                    Tentar salvar de novo
                  </Button>
                }
              >
                {errorText(save.error)}
              </Message>
            )}
            {actionError && !pending && (
              <Message
                tone="error"
                onClose={() => {
                  transition.reset();
                  createDraft.reset();
                  discard.reset();
                }}
              >
                {errorText(actionError)}
              </Message>
            )}
            {version.error && (
              <Message
                tone="error"
                action={
                  <Button onPress={() => void version.refetch()}>Tentar de novo</Button>
                }
              >
                {errorText(version.error)}
              </Message>
            )}
          </div>

          <aside
            className={css.left}
            aria-label="Blocos e estrutura"
            hidden={!panels.left}
          >
            <Tabs
              label="Painel esquerdo"
              value={leftTab}
              onChange={setLeftTab}
              panelId="painel-esquerdo"
              items={[
                ['blocks', 'Blocos'],
                ['outline', 'Estrutura'],
              ]}
            />
            <div
              className={css.panelBody}
              id="painel-esquerdo"
              role="tabpanel"
              aria-label={leftTab === 'blocks' ? 'Blocos' : 'Estrutura'}
            >
              {leftTab === 'outline' ? (
                <BlockMenu>
                  <Outline types={typeMap} editable={editable} />
                </BlockMenu>
              ) : editable ? (
                <Palette
                  types={types.data ?? []}
                  onAdded={() => {
                    if (isNarrow()) setPanels({ left: false, right: false });
                  }}
                />
              ) : (
                <p className={styles.help}>
                  {!can('EDITOR')
                    ? 'O seu papel é só de consulta.'
                    : versionId
                      ? 'A edição está bloqueada nesta etapa.'
                      : 'Crie um rascunho para adicionar blocos.'}
                </p>
              )}
            </div>
          </aside>

          <Stage>
            {viewId ? (
              <BlockMenu>
                <Canvas
                  types={typeMap}
                  locale={locale}
                  editable={editable}
                  path={headData.route}
                  onEditFragment={(id) =>
                    void navigate({
                      to: '/editor/$kind/$itemId',
                      params: { kind: 'fragment', itemId: id },
                      search: { page: itemId },
                    })
                  }
                />
              </BlockMenu>
            ) : (
              <p>Nenhuma versão.</p>
            )}
          </Stage>
          <PathBar root={kindLabel} />

          <aside className={css.right} aria-label="Propriedades" hidden={!panels.right}>
            <Tabs
              label="Painel direito"
              value={tab}
              onChange={setTab}
              panelId="painel-direito"
              items={[
                ['block', 'Bloco'],
                ['item', kindLabel],
                ['review', 'Revisão'],
                ['versions', 'Versões'],
              ]}
            />
            <div
              className={css.panelBody}
              id="painel-direito"
              role="tabpanel"
              aria-label={
                {
                  block: 'Bloco',
                  item: kindLabel,
                  review: 'Revisão',
                  versions: 'Versões',
                }[tab]
              }
            >
              <fieldset
                // nome e posição do fragmento valem na hora, mesmo sem rascunho
                disabled={
                  (!editable &&
                    (tab === 'block' || (tab === 'item' && kind === 'page'))) ||
                  (tab === 'item' && kind === 'fragment' && !canChangeNow)
                }
                className={css.plainFieldset}
              >
                {tab === 'block' && (
                  <BlockInspector
                    types={typeMap}
                    sources={sources.data ?? []}
                    editable={editable}
                  />
                )}
                {tab === 'item' &&
                  (kind === 'page' ? (
                    <PageSettings
                      pageId={itemId}
                      route={headData.route}
                      isPattern={headData.isPattern}
                      locale={locale}
                      editable={editable}
                      canMove={canChangeNow}
                      onRouteChanged={refresh}
                    />
                  ) : (
                    <FragmentSettings fragment={headData.fragment!} onSaved={refresh} />
                  ))}
              </fieldset>
              {tab === 'review' && versionId && (
                <ReviewPanel kind={kind} versionId={versionId} types={typeMap} />
              )}
              {tab === 'review' && !versionId && (
                <p className={styles.help}>Sem versão aberta.</p>
              )}
              {tab === 'versions' && (
                <VersionsPanel kind={kind} itemId={itemId} onRestored={refresh} />
              )}
            </div>
          </aside>

          {pending && (
            <ActionForm
              key={pending}
              pending={pending}
              busy={transition.isPending}
              error={transition.error}
              onCancel={() => {
                setPending(null);
                transition.reset();
              }}
              onSubmit={(body) => transition.mutate(body)}
            />
          )}
          {dialog === 'actions' && (
            <ActionSearch
              blocks={insertable(types.data ?? [])}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
        </div>
      </DragLayer>
    </CommandScopeProvider>
  );
}

const LOCKED: Record<string, string> = {
  IN_REVIEW:
    'Em revisão: a edição está bloqueada até a versão ser aprovada ou voltar a ser ' +
    'rascunho.',
  APPROVED: 'Aprovada: para mudar algo, volte a editar (a aprovação é desfeita).',
  SCHEDULED: 'Agendada: para mudar algo, cancele o agendamento.',
};
const errorText = (error: unknown) =>
  error instanceof ApiError
    ? `${error.title}: ${error.message}`
    : (error as Error).message;

function Message({
  tone = 'info',
  icon,
  action,
  onClose,
  children,
}: {
  tone?: 'info' | 'error';
  icon?: typeof Eye;
  action?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}) {
  const Icon = icon ?? (tone === 'error' ? TriangleAlert : undefined);
  return (
    <div
      className={css.message}
      data-tone={tone}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {Icon && <Icon size={16} aria-hidden />}
      <span className={css.messageText}>{children}</span>
      {action}
      {onClose && <IconButton icon={X} label="Fechar mensagem" onPress={onClose} />}
    </div>
  );
}

function ActionForm({
  pending,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  pending: Exclude<Pending, null>;
  busy: boolean;
  error: unknown;
  onCancel: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) {
  const [text, setText] = useState('');
  const local = (date: Date) =>
    new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  const [at, setAt] = useState(() => local(new Date(Date.now() + 3600_000)));
  const [until, setUntil] = useState('');
  const morning = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(9, 0, 0, 0);
    return local(date);
  };
  const [soon] = useState(() =>
    [
      { value: local(new Date(Date.now() + 3600_000)), label: 'Em 1 hora' },
      { value: morning(1), label: 'Amanhã, 9h' },
      { value: morning((8 - new Date().getDay()) % 7 || 7), label: 'Segunda, 9h' },
    ].filter(
      (option, i, all) => all.findIndex((other) => other.value === option.value) === i,
    ),
  );
  const later = (days: number) => {
    const date = new Date(at);
    date.setDate(date.getDate() + days);
    return local(date);
  };
  const endsTooEarly = pending === 'SCHEDULE' && !!until && until <= at;
  const spelled = (value: string) =>
    value
      ? new Date(value).toLocaleString('pt-BR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
  const config = {
    SUBMIT: {
      title: 'Enviar para revisão',
      label: 'O que mudou (opcional)',
      need: false,
    },
    REQUEST_CHANGES: {
      title: 'Pedir alterações',
      label: 'O que precisa mudar',
      need: true,
    },
    EMERGENCY: {
      title: 'Publicação emergencial (sem aprovação)',
      label: 'Justificativa (fica na auditoria)',
      need: true,
    },
    SCHEDULE: { title: 'Agendar publicação', label: '', need: false },
  }[pending];
  return (
    <FormDialog title={config.title} onClose={onCancel}>
      <form
        className={css.stack}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending === 'SUBMIT') onSubmit({ action: 'SUBMIT', changeNote: text });
          if (pending === 'REQUEST_CHANGES')
            onSubmit({ action: 'REQUEST_CHANGES', comment: text });
          if (pending === 'EMERGENCY')
            onSubmit({ action: 'PUBLISH', emergency: true, emergencyReason: text });
          if (pending === 'SCHEDULE')
            onSubmit({
              action: 'SCHEDULE',
              publishAt: new Date(at).toISOString(),
              unpublishAt: until ? new Date(until).toISOString() : undefined,
            });
        }}
      >
        {pending === 'SCHEDULE' ? (
          <div className={css.stack}>
            <ChoiceField
              label="Quando publicar"
              value={at}
              onChange={setAt}
              options={soon}
            />
            <Field
              label="Ou escolha data e hora"
              type="datetime-local"
              value={at}
              minimum={local(new Date())}
              onChange={setAt}
              isRequired
              description={at && `Publica ${spelled(at)}.`}
            />
            <ToggleField
              label="Tirar do ar sozinha depois"
              value={!!until}
              onChange={(value) => setUntil(value && at ? later(7) : '')}
            />
            {until && at && (
              <>
                <ChoiceField
                  label="Fica no ar por"
                  value={until}
                  onChange={setUntil}
                  options={[
                    { value: later(7), label: '7 dias' },
                    { value: later(15), label: '15 dias' },
                    { value: later(30), label: '30 dias' },
                  ]}
                />
                <Field
                  label="Ou escolha quando sai"
                  type="datetime-local"
                  value={until}
                  minimum={at}
                  onChange={setUntil}
                  description={
                    endsTooEarly
                      ? 'Precisa ser depois da publicação.'
                      : `Sai do ar ${spelled(until)}.`
                  }
                />
              </>
            )}
          </div>
        ) : (
          <Field
            label={config.label}
            multiline
            value={text}
            onChange={setText}
            isRequired={config.need}
          />
        )}
        <ErrorBox error={error} />
        <div className={styles.row}>
          <Button
            type="submit"
            variant="primary"
            isDisabled={
              busy ||
              (config.need && !text.trim()) ||
              (pending === 'SCHEDULE' && !at) ||
              endsTooEarly
            }
          >
            {
              {
                SUBMIT: 'Enviar para revisão',
                REQUEST_CHANGES: 'Pedir alterações',
                EMERGENCY: 'Publicar agora',
                SCHEDULE: 'Agendar',
              }[pending]
            }
          </Button>
          <Button variant="ghost" onPress={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

/*
 * ------------------------------------------------------------------ configurações do
 * item
 */

function PageSettings({
  pageId,
  route,
  isPattern,
  locale,
  editable,
  canMove,
  onRouteChanged,
}: {
  pageId: string;
  route?: string;
  isPattern?: boolean;
  locale: string;
  editable: boolean;
  canMove: boolean;
  onRouteChanged: () => void;
}) {
  const doc = useEditor((state) => state.doc);
  const change = useEditor((state) => state.change);
  const [address, setAddress] = useState(splitPath(route ?? ''));
  const slug = address.leaf ? `${address.parent}/${address.leaf}` : '';
  const [redirect, setRedirect] = useState(true);
  const setRoute = useMutation({
    mutationFn: () =>
      api(`/pages/${pageId}/routes/default`, {
        method: 'PUT',
        body: { slug, createRedirect: redirect },
      }),
    onSuccess: onRouteChanged,
  });
  if (!doc) return null;
  const localeFields = doc.locales[locale] ?? { title: '' };
  const set = (field: 'title' | 'metaTitle' | 'metaDescription', value: string) =>
    change((draft) => {
      draft.locales[locale] = { ...draft.locales[locale], [field]: value };
    });
  return (
    <div className={css.stack}>
      <h2 className={css.sectionTitle}>Título e SEO ({locale})</h2>
      <Field
        label="Título da página"
        value={localeFields.title}
        isRequired
        onChange={(value) => set('title', value)}
        isDisabled={!editable}
      />
      <Field
        label="Título para buscadores"
        value={localeFields.metaTitle ?? ''}
        placeholder={localeFields.title}
        idealLength={60}
        description="Vazio, usa o título da página."
        onChange={(value) => set('metaTitle', value)}
        isDisabled={!editable}
      />
      <Field
        label="Descrição para buscadores"
        multiline
        idealLength={160}
        description="Resumo que aparece embaixo do título no Google."
        value={localeFields.metaDescription ?? ''}
        onChange={(value) => set('metaDescription', value)}
        isDisabled={!editable}
      />
      <h2 className={css.sectionTitle}>Endereço</h2>
      {route === '/' ? (
        <span className={styles.help}>A página inicial não muda de endereço.</span>
      ) : (
        <fieldset disabled={!canMove} className={`${css.plainFieldset} ${css.stack}`}>
          {!canMove && (
            <span className={styles.help}>
              A página está no ar: só quem tem o papel de Publicador muda o endereço.
            </span>
          )}
          <AddressField
            parent={address.parent}
            leaf={address.leaf}
            exclude={route}
            onParent={(parent) => setAddress({ ...address, parent })}
            onLeaf={(leaf) => setAddress({ ...address, leaf })}
            description={
              isPattern
                ? 'O trecho com dois-pontos muda para cada item.'
                : 'As subpáginas mudam junto.'
            }
          />
          <ToggleField
            label="Levar do endereço antigo para o novo"
            value={redirect}
            onChange={setRedirect}
            description="Quem usar um link antigo continua chegando aqui."
          />
          <div>
            <Button
              onPress={() => setRoute.mutate()}
              isDisabled={!slug || slug === route || setRoute.isPending}
            >
              Mudar endereço
            </Button>
          </div>
          <ErrorBox error={setRoute.error} />
        </fieldset>
      )}
    </div>
  );
}

function FragmentSettings({
  fragment,
  onSaved,
}: {
  fragment: Fragment;
  onSaved: () => void;
}) {
  const placement = fragment.attributes?.placement ?? {};
  const [name, setName] = useState(fragment.name);
  const [slot, setSlot] = useState(placement.slot ?? 'none');
  const [scope, setScope] = useState(placement.scope ?? 'ALL');
  const [prefixes, setPrefixes] = useState(placement.prefixes ?? []);
  const needsPages = slot !== 'none' && scope !== 'ALL';
  const save = useMutation({
    mutationFn: () =>
      api(`/content/fragment/${fragment.id}`, {
        method: 'PATCH',
        body: {
          name,
          rowVersion: fragment.rowVersion,
          attributes: { placement: { slot, scope, prefixes } },
        },
      }),
    onSuccess: onSaved,
  });
  return (
    <div className={css.stack}>
      <p className={styles.help}>
        Nome e posição valem na hora (não dependem de publicar). O conteúdo segue o fluxo
        de versões.
      </p>
      <Field label="Nome" value={name} onChange={setName} />
      <OptionField
        label="Onde aparece"
        value={slot}
        onChange={setSlot}
        description={
          slot === 'none'
            ? 'Nas páginas em que você colocar o bloco Fragmento.'
            : undefined
        }
        options={[
          { value: 'header', label: 'Cabeçalho' },
          { value: 'footer', label: 'Rodapé' },
          { value: 'none', label: 'Avulso' },
        ]}
      />
      {slot !== 'none' && (
        <OptionField
          label="Em quais páginas"
          value={scope}
          onChange={setScope}
          description={
            'Quando dois servem para a mesma página, vale o escolhido para ela, e não ' +
            'o de todas. Sem nenhum, a página fica sem.'
          }
          options={[
            { value: 'ALL', label: 'Todas' },
            { value: 'PREFIX', label: 'Só em algumas' },
            { value: 'EXCEPT', label: 'Todas, menos algumas' },
          ]}
        />
      )}
      {needsPages && (
        <PathsField
          label={scope === 'EXCEPT' ? 'Páginas sem este fragmento' : 'Páginas'}
          value={prefixes}
          onChange={setPrefixes}
          description={
            'Vale para a página e para tudo que fica dentro dela. A página inicial ' +
            'conta só ela mesma.'
          }
        />
      )}
      <div>
        <Button
          onPress={() => save.mutate()}
          isDisabled={
            save.isPending || !name.trim() || (needsPages && prefixes.length === 0)
          }
        >
          Salvar
        </Button>
      </div>
      {save.isSuccess && (
        <span className={styles.help} role="status">
          Salvo.
        </span>
      )}
      <ErrorBox error={save.error} />
    </div>
  );
}
