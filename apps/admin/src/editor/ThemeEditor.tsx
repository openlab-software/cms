import type { ThemeTokens } from '@cms/layout-engine';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useBlocker, useNavigate, useParams } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ellipsis,
  ExternalLink,
  Monitor,
  PanelLeft,
  Pencil,
  Redo2,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  ApiError,
  type BlockNode,
  type BlockType,
  type Fragment,
  type Theme,
  type Version,
  type VersionSummary,
} from '@/lib/api';
import { usePersonName } from '@/lib/people';
import { can, canChange, useRetryAfterSignIn } from '@/lib/session';
import { fragmentInSlot, pageName, usePages } from '@/lib/content';
import { publishTheme, putThemeOnSite, useRefreshThemes } from '@/lib/themes';
import {
  ActionMenu,
  ask,
  Badge,
  Button,
  ErrorBox,
  Field,
  FormDialog,
  IconButton,
  Segmented,
  statusTone,
  styles,
  Tabs,
} from '@/ui/components';
import { PickerField } from '@/ui/fields';
import { StaticCanvas } from './Canvas';
import * as css from './editor.css';
import { STATUS } from './Panels';
import { Stage } from './Stage';
import { useEditor, type Breakpoint } from './store';
import { PresetPicker, ThemeControls } from './ThemeControls';
import { ZoomMenu } from './Toolbar';

const DEVICES = [
  { value: 'xs', label: 'Celular', icon: Smartphone },
  { value: 'md', label: 'Tablet', icon: Tablet },
  { value: 'lg', label: 'Desktop', icon: Monitor },
] as const satisfies readonly { value: Breakpoint; label: string; icon: unknown }[];
const HISTORY = 60;
const siteUrl = (import.meta.env.VITE_SITE_URL ?? 'http://localhost:4321').replace(
  /\/$/,
  '',
);
const errorText = (error: unknown) =>
  error instanceof ApiError
    ? `${error.title}: ${error.message}`
    : (error as Error).message;

/**
 * Personalização de um tema em tela cheia: opções à esquerda e, à direita, uma página do
 * site com o tema aplicado na hora.
 */
export function ThemeEditor() {
  const { themeId } = useParams({ from: '/temas/$themeId' });
  const theme = useQuery({
    queryKey: ['themes', themeId],
    queryFn: () => api<Theme>(`/content/theme/${themeId}`),
    staleTime: 0,
    gcTime: 0,
  });
  const navigate = useNavigate();
  if (theme.isLoading)
    return (
      <main className={styles.main} role="status">
        Carregando tema…
      </main>
    );
  if (!theme.data)
    return (
      <main className={styles.main}>
        <ErrorBox error={theme.error} />
        <div>
          <Button onPress={() => void navigate({ to: '/temas' })}>Voltar</Button>
        </div>
      </main>
    );
  return <Workspace key={themeId} theme={theme.data} />;
}

type Draft = { versionId: string; rowVersion: number };
const draftOf = (theme: Theme): Draft | null =>
  theme.draftVersion
    ? { versionId: theme.draftVersion.id, rowVersion: theme.draftVersion.rowVersion }
    : null;

function Workspace({ theme }: { theme: Theme }) {
  const navigate = useNavigate();
  const refresh = useRefreshThemes();
  const breakpoint = useEditor((state) => state.breakpoint);
  const setBreakpoint = useEditor((state) => state.setBreakpoint);
  const [tab, setTab] = useState<'customize' | 'catalog' | 'versions'>('customize');
  const [panelOpen, setPanelOpen] = useState(
    () => !window.matchMedia('(max-width: 1100px)').matches,
  );
  const [renaming, setRenaming] = useState(false);
  const [notice, setNotice] = useState('');
  const isReadOnly = !can('EDITOR');
  const { isDefault, publishedTokens, draftTokens } = theme.attributes;

  /* ---------- valores, desfazer e refazer ---------- */
  const [history, setHistory] = useState(() => ({
    past: [] as ThemeTokens[],
    present: (draftTokens ?? publishedTokens)!,
    future: [] as ThemeTokens[],
  }));
  const tokens = history.present;
  const latest = useRef(tokens);
  latest.current = tokens;
  const saved = useRef(tokens);
  const lastChange = useRef(0);
  const change = (next: ThemeTokens) => {
    // arrastar um controle gera dezenas de valores: os que chegam juntos viram um passo
    // só do desfazer
    const joined = Date.now() - lastChange.current < 400;
    lastChange.current = Date.now();
    setNotice('');
    setHistory(({ past, present }) => ({
      past: joined && past.length ? past : [...past, present].slice(-HISTORY),
      present: next,
      future: [],
    }));
  };
  const undo = () =>
    setHistory((current) =>
      current.past.length
        ? {
            past: current.past.slice(0, -1),
            present: current.past.at(-1)!,
            future: [current.present, ...current.future],
          }
        : current,
    );
  const redo = () =>
    setHistory((current) =>
      current.future.length
        ? {
            past: [...current.past, current.present],
            present: current.future[0],
            future: current.future.slice(1),
          }
        : current,
    );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
      if (
        (event.target as HTMLElement).closest(
          'input:not([type="range"], [type="color"]), textarea',
        )
      )
        return;
      event.preventDefault();
      (event.shiftKey ? redo : undo)();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ---------- salvar: o rascunho é criado na primeira alteração ---------- */
  const draft = useRef(draftOf(theme));
  const save = useMutation({
    mutationFn: async () => {
      if (!draft.current) {
        const version = await api<Version>(`/items/theme/${theme.id}/drafts`, {
          method: 'POST',
          body: {},
        });
        draft.current = {
          versionId: version.summary.id,
          rowVersion: version.summary.rowVersion,
        };
      }
      const sent = latest.current;
      const { versionId, rowVersion } = draft.current;
      const result = await api<{ rowVersion: number }>(`/versions/theme/${versionId}`, {
        method: 'PATCH',
        body: { rowVersion, operations: [{ op: 'add', path: '/tokens', value: sent }] },
      });
      draft.current = { versionId, rowVersion: result.rowVersion };
      saved.current = sent;
    },
  });
  const inFlight = useRef<Promise<unknown> | null>(null);
  /** Um envio por vez: dois com o mesmo rowVersion dariam conflito. */
  const saveNow = () =>
    (inFlight.current ??= save.mutateAsync().finally(() => {
      inFlight.current = null;
    }));
  const flush = async () => {
    if (inFlight.current) await inFlight.current;
    if (latest.current !== saved.current) await saveNow();
  };
  const dirty = tokens !== saved.current;
  useEffect(() => {
    if (!dirty || save.isPending || save.isError) return;
    const timer = setTimeout(() => {
      saveNow().catch(() => {
        /* o erro aparece na faixa de mensagens */
      });
    }, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokens, dirty, save.isPending, save.isError]);

  useRetryAfterSignIn(save.reset);
  const leaving = useRef(false);
  useBlocker({
    enableBeforeUnload: () => latest.current !== saved.current,
    shouldBlockFn: async () => {
      if (leaving.current) return false;
      try {
        await flush();
        await refresh();
        return false;
      } catch {
        ask(
          'Não foi possível salvar. Sair mesmo assim?',
          () => {
            leaving.current = true;
            void navigate({ to: '/temas' });
          },
          { action: 'Sair sem salvar', detail: 'As últimas alterações serão perdidas.' },
        );
        return true;
      }
    },
  });

  /* ---------- publicar ---------- */
  const publish = useMutation({
    mutationFn: async () => {
      await flush();
      const versionId = draft.current?.versionId;
      if (!isDefault) await putThemeOnSite(theme.id, versionId);
      else if (versionId) await publishTheme(versionId);
      draft.current = null;
    },
    onSuccess: () =>
      setNotice(
        isDefault
          ? 'Publicado. O site já mostra as alterações.'
          : 'Este tema agora está em uso no site.',
      ),
    // se publicar der certo e a troca falhar, o rascunho não existe mais: relê do
    // servidor nos dois casos
    onSettled: async () => {
      await refresh();
      draft.current = draftOf(await api<Theme>(`/content/theme/${theme.id}`));
    },
  });
  const discard = useMutation({
    mutationFn: async () => {
      if (inFlight.current) await inFlight.current.catch(() => undefined);
      if (draft.current)
        await api(`/versions/theme/${draft.current.versionId}`, { method: 'DELETE' });
      draft.current = null;
      saved.current = publishedTokens!;
      setHistory({ past: [], present: publishedTokens!, future: [] });
    },
    onSuccess: () => {
      save.reset();
      setNotice('Rascunho descartado.');
      void refresh();
    },
  });
  const rename = useMutation({
    mutationFn: (name: string) =>
      api(`/content/theme/${theme.id}`, { method: 'PATCH', body: { name } }),
    onSuccess: () => {
      setRenaming(false);
      void refresh();
    },
  });

  const hasDraft = !!(draft.current || dirty);
  const busy = publish.isPending || discard.isPending;
  const actionError = publish.error ?? discard.error;
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const saveState = save.isError
    ? 'Não salvo'
    : save.isPending
      ? 'Salvando…'
      : dirty
        ? 'Alterações não salvas'
        : hasDraft
          ? 'Rascunho salvo'
          : '';
  return (
    <div className={css.layout}>
      <header className={css.topbar}>
        <div className={css.zoneStart}>
          <IconButton
            icon={ArrowLeft}
            label="Voltar para Temas"
            onPress={() => void navigate({ to: '/temas' })}
          />
          <IconButton
            icon={PanelLeft}
            label={panelOpen ? 'Esconder opções' : 'Mostrar opções'}
            pressed={panelOpen}
            onPress={() => setPanelOpen(!panelOpen)}
          />
          <div className={css.docTitle}>
            <h1 title={theme.name}>{theme.name}</h1>
            <span className={css.docMeta}>
              {isDefault ? 'Tema em uso no site' : 'Tema guardado'}
              {hasDraft ? ' · com alterações não publicadas' : ''}
            </span>
          </div>
        </div>
        <div className={css.zoneCenter}>
          <Segmented
            label="Tamanho de tela"
            value={breakpoint}
            onChange={setBreakpoint}
            items={DEVICES}
          />
          <ZoomMenu />
          <span className={css.divider} aria-hidden />
          <div className={css.actions}>
            <IconButton
              icon={Undo2}
              label="Desfazer"
              shortcut="Ctrl+Z"
              isDisabled={!history.past.length || busy}
              onPress={undo}
            />
            <IconButton
              icon={Redo2}
              label="Refazer"
              shortcut="Ctrl+Shift+Z"
              isDisabled={!history.future.length || busy}
              onPress={redo}
            />
          </div>
        </div>
        <div className={css.zoneEnd}>
          <span className={css.status} role="status" data-error={save.isError}>
            {saveState}
          </span>
          {can('PUBLISHER') &&
            (isDefault ? (
              <Button
                variant="primary"
                isDisabled={busy || !hasDraft}
                onPress={() => publish.mutate()}
              >
                Publicar
              </Button>
            ) : (
              <Button
                variant="primary"
                isDisabled={busy}
                onPress={() =>
                  ask(`Usar o tema ${theme.name} no site?`, () => publish.mutate(), {
                    action: 'Usar no site',
                    danger: false,
                    detail: 'O visual do site inteiro muda na hora.',
                  })
                }
              >
                Usar no site
              </Button>
            ))}
          <ActionMenu
            label="Mais ações"
            trigger={<Ellipsis aria-hidden />}
            items={[
              { label: 'Ver o site', icon: ExternalLink, href: siteUrl },
              ...(canChange(theme)
                ? [
                    {
                      label: 'Renomear…',
                      icon: Pencil,
                      onSelect: () => setRenaming(true),
                    },
                  ]
                : []),
              ...(publishedTokens && hasDraft && !isReadOnly
                ? [
                    {
                      label: 'Descartar alterações',
                      icon: Trash2,
                      danger: true,
                      isDisabled: busy,
                      onSelect: () =>
                        ask(
                          'Descartar as alterações não publicadas?',
                          () => discard.mutate(),
                          {
                            action: 'Descartar',
                          },
                        ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </header>

      <div className={css.messages}>
        {notice && (
          <div className={css.message} role="status">
            <span className={css.messageText}>{notice}</span>
          </div>
        )}
        {save.isError && (
          <div className={css.message} data-tone="error" role="alert">
            <span className={css.messageText}>
              {conflict
                ? 'Outra pessoa alterou este tema. Recarregue para continuar; as suas ' +
                  'últimas ' +
                  'alterações serão substituídas.'
                : errorText(save.error)}
            </span>
            {conflict ? (
              <Button
                onPress={() => {
                  leaving.current = true;
                  saved.current = latest.current;
                  window.location.reload();
                }}
              >
                Recarregar
              </Button>
            ) : (
              <Button onPress={() => save.reset()}>Tentar salvar de novo</Button>
            )}
          </div>
        )}
        {actionError && !save.isError && (
          <div className={css.message} data-tone="error" role="alert">
            <span className={css.messageText}>{errorText(actionError)}</span>
          </div>
        )}
      </div>

      <aside
        className={css.left}
        style={{ width: 320 }}
        aria-label="Opções do tema"
        hidden={!panelOpen}
      >
        <Tabs
          label="Opções do tema"
          value={tab}
          onChange={setTab}
          panelId="painel-tema"
          items={[
            ['customize', 'Personalizar'],
            ['catalog', 'Catálogo'],
            ['versions', 'Versões'],
          ]}
        />
        <div
          className={css.panelBody}
          id="painel-tema"
          role="tabpanel"
          aria-label={
            { customize: 'Personalizar', catalog: 'Catálogo', versions: 'Versões' }[tab]
          }
        >
          {tab === 'customize' ? (
            <ThemeControls
              tokens={tokens}
              disabled={busy || isReadOnly}
              onChange={change}
            />
          ) : tab === 'catalog' ? (
            <PresetPicker
              tokens={tokens}
              disabled={busy || isReadOnly}
              onChange={change}
            />
          ) : (
            <ThemeVersions
              themeId={theme.id}
              disabled={busy || isReadOnly}
              onUse={(version) => {
                change(version);
                setTab('customize');
              }}
            />
          )}
        </div>
      </aside>

      <ThemePreview tokens={tokens} />

      {renaming && (
        <RenameDialog
          name={theme.name}
          busy={rename.isPending}
          error={rename.error}
          onSubmit={rename.mutate}
          onClose={() => {
            setRenaming(false);
            rename.reset();
          }}
        />
      )}
    </div>
  );
}

function RenameDialog({
  name: current,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  name: string;
  busy: boolean;
  error: unknown;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(current);
  return (
    <FormDialog title="Renomear tema" onClose={onClose}>
      <form
        className={css.stack}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(name);
        }}
      >
        <Field label="Nome" value={name} onChange={setName} isRequired />
        <ErrorBox error={error} />
        <div className={styles.row}>
          <Button type="submit" variant="primary" isDisabled={busy || !name.trim()}>
            Salvar
          </Button>
          <Button variant="ghost" onPress={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function ThemeVersions({
  themeId,
  disabled,
  onUse,
}: {
  themeId: string;
  disabled: boolean;
  onUse: (tokens: ThemeTokens) => void;
}) {
  const nameOf = usePersonName();
  const versions = useQuery({
    queryKey: ['versions', 'theme', themeId],
    staleTime: 0,
    queryFn: async () =>
      (await api<{ items: VersionSummary[] }>(`/items/theme/${themeId}/versions`)).items,
  });
  const load = useMutation({
    mutationFn: async (versionId: string) =>
      (await api<Version>(`/versions/theme/${versionId}`)).document.tokens!,
    onSuccess: onUse,
  });
  return (
    <div className={css.stack}>
      {(versions.data ?? []).map((version) => (
        <div key={version.id} className={css.entry}>
          <div className={styles.row}>
            <strong>v{version.versionNumber}</strong>
            <Badge tone={statusTone(version.status)}>
              {STATUS[version.status] ?? version.status}
            </Badge>
          </div>
          <div className={styles.help}>
            {nameOf(version.createdBy) || '—'} ·{' '}
            {version.createdAt ? new Date(version.createdAt).toLocaleString('pt-BR') : ''}
          </div>
          {version.status !== 'DRAFT' && (
            <Button
              variant="ghost"
              isDisabled={disabled || load.isPending}
              onPress={() => load.mutate(version.id)}
            >
              Usar estes valores
            </Button>
          )}
        </div>
      ))}
      <ErrorBox error={load.error ?? versions.error} />
    </div>
  );
}

/* ------------------------------------------------------------------ prévia */

const block = (
  id: string,
  type: string,
  props: Record<string, unknown>,
  children?: BlockNode[],
  columns?: number,
): BlockNode => ({
  id: `amostra-${id}`,
  type,
  props,
  children,
  ...(columns ? { layout: { md: { colSpan: columns } } } : {}),
});
/**
 * Mostra de uma vez o que o tema muda, mesmo quando as páginas do site ainda têm pouco
 * conteúdo.
 */
const SAMPLE: BlockNode[] = [
  block('abertura', 'SECTION', { spacing: 'LG', background: 'NONE' }, [
    block('titulo', 'HEADING', { text: 'Título principal da página', level: 1 }),
    block('texto', 'RICH_TEXT', {
      text:
        'Este é um parágrafo de exemplo. Ele mostra a fonte, o tamanho e a cor do ' +
        'texto do ' +
        'site.\n\nUm segundo parágrafo ajuda a ver o espaço entre as linhas.',
    }),
    block(
      'principal',
      'BUTTON',
      { label: 'Ação principal', href: '#', variant: 'PRIMARY' },
      undefined,
      2,
    ),
    block(
      'secundaria',
      'BUTTON',
      { label: 'Ação secundária', href: '#', variant: 'SECONDARY' },
      undefined,
      2,
    ),
  ]),
  block('superficie', 'SECTION', { spacing: 'MD', background: 'SURFACE' }, [
    block('subtitulo', 'HEADING', { text: 'Seção com fundo de superfície', level: 2 }),
    block('detalhe', 'HEADING', { text: 'Um título menor', level: 3 }),
    block('apoio', 'RICH_TEXT', { text: 'Texto sobre a cor de superfície.' }),
  ]),
  block('destaque', 'SECTION', { spacing: 'MD', background: 'PRIMARY' }, [
    block('chamada', 'HEADING', { text: 'Seção em destaque', level: 2 }),
    block('chamada-texto', 'RICH_TEXT', { text: 'Texto sobre a cor principal.' }),
  ]),
];

type Published = { publishedVersion: VersionSummary | null };
const publishedTree = async (kind: 'page' | 'fragment', item?: Published) =>
  item?.publishedVersion
    ? (await api<Version>(`/versions/${kind}/${item.publishedVersion.id}`)).document.tree
    : [];

function ThemePreview({ tokens }: { tokens: ThemeTokens }) {
  const [choice, setChoice] = useState('');
  const types = useQuery({
    queryKey: ['block-types'],
    queryFn: () => api<BlockType[]>('/block-types'),
  });
  const pages = usePages();
  const published = (pages.data?.items ?? []).filter(
    (page) => page.publishedVersion && page.routes[0],
  );
  const selected =
    choice ||
    published.find((page) => page.routes[0].fullPath === '/')?.id ||
    (pages.isLoading ? '' : 'sample');
  const page = published.find((candidate) => candidate.id === selected);
  const path = page?.routes[0].fullPath ?? '/';
  const frame = useQuery({
    queryKey: ['theme-preview-frame', path],
    queryFn: async () => {
      const { items } = await api<{ items: Fragment[] }>('/content/fragment');
      const inSlot = (slot: 'header' | 'footer') =>
        publishedTree('fragment', fragmentInSlot(items, slot, path) ?? undefined);
      const [header, footer] = await Promise.all([inSlot('header'), inSlot('footer')]);
      return { header, footer };
    },
  });
  const content = useQuery({
    queryKey: ['theme-preview-page', page?.publishedVersion?.id],
    enabled: !!page,
    queryFn: () => publishedTree('page', page),
  });
  const body = selected === 'sample' ? SAMPLE : content.data;
  const regions = useMemo(
    () => ({
      header: frame.data?.header ?? [],
      main: body ?? [],
      footer: frame.data?.footer ?? [],
    }),
    [frame.data, body],
  );
  const typeMap = useMemo(
    () => new Map((types.data ?? []).map((blockType) => [blockType.code, blockType])),
    [types.data],
  );
  const error = types.error ?? pages.error ?? frame.error ?? content.error;
  return (
    <Stage
      toolbar={
        <div className={css.previewPicker}>
          <PickerField
            label="Ver na página"
            value={selected}
            onChange={setChoice}
            isLoading={pages.isLoading}
            options={[
              ...published.map((candidate) => ({
                value: candidate.id,
                label: pageName(candidate),
                hint: candidate.routes[0].fullPath,
              })),
              { value: 'sample', label: 'Amostra de elementos' },
            ]}
          />
        </div>
      }
    >
      {error ? (
        <ErrorBox error={error} />
      ) : types.data && frame.data && body ? (
        <StaticCanvas regions={regions} types={typeMap} locale="pt-BR" tokens={tokens} />
      ) : (
        <p role="status">Carregando prévia…</p>
      )}
    </Stage>
  );
}
