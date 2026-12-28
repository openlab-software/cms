import { useDraggable, useDragOperation, useDroppable } from '@dnd-kit/react';
import { useQuery } from '@tanstack/react-query';
import {
  buildLayoutCss,
  DEFAULT_BREAKPOINTS,
  themeColorScheme,
  themeVariables,
  type ThemeTokens,
} from '@cms/layout-engine';
import { GripVertical } from 'lucide-react';
import {
  createContext,
  useContext,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { pluginBlocks } from '@/generated/pluginBlocks';
import { api, type BlockNode, type BlockType, type Version } from '@/lib/api';
import { useFragments } from '@/lib/content';
import { useActiveTheme } from '@/lib/themes';
import * as css from './editor.css';
import './siteFonts';
import { ROOT, useEditor } from './store';

/**
 * Canvas do editor: mesma árvore e o MESMO CSS de layout do site (gerado por
 * @cms/layout-engine), só que com
 * @container em vez de @media — assim celular, tablet e desktop são simulados pela
 * largura da moldura.
 * Blocos do core têm uma prévia em React equivalente ao componente Astro; blocos de
 * plugins usam o próprio componente do plugin; blocos renderizados por backend pedem o
 * HTML ao BFF.
 */
export function Canvas({
  types,
  locale,
  editable,
}: {
  types: Map<string, BlockType>;
  locale: string;
  editable: boolean;
}) {
  const doc = useEditor((state) => state.doc);
  const select = useEditor((state) => state.select);
  const layoutCss = useMemo(
    () =>
      doc
        ? buildLayoutCss(doc.tree, DEFAULT_BREAKPOINTS, {
            query: 'container',
            containerName: 'cms',
          })
        : '',
    [doc],
  );
  const theme = useActiveTheme();
  if (!doc) return null;
  return (
    <div
      className={css.frame}
      style={themeStyle(theme.data?.attributes.publishedTokens)}
      onClickCapture={(event) => {
        // no canvas, links e botões dos blocos não navegam
        if ((event.target as HTMLElement).closest('a, button[type="submit"], form'))
          event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) select(null);
      }}
    >
      <style>{layoutCss}</style>
      <div data-cms-root data-empty={doc.tree.length === 0 || undefined}>
        <Nodes
          nodes={doc.tree}
          parentId={ROOT}
          types={types}
          locale={locale}
          editable={editable}
        />
      </div>
    </div>
  );
}

function Nodes({
  nodes,
  parentId,
  types,
  locale,
  editable,
}: {
  nodes: BlockNode[];
  parentId: string;
  types: Map<string, BlockType>;
  locale: string;
  editable: boolean;
}) {
  return (
    <>
      {nodes.map((node, i) => (
        <CanvasBlock
          key={node.id}
          node={node}
          index={i}
          parentId={parentId}
          types={types}
          locale={locale}
          editable={editable}
        />
      ))}
      <DropZone parentId={parentId} index={nodes.length} end />
      {nodes.length === 0 && (
        <div className={css.emptyContainer}>
          {!editable
            ? 'Nenhum bloco'
            : parentId === ROOT
              ? 'Página vazia. Arraste um bloco para cá ou clique nele na lista de ' +
                'blocos.'
              : 'Arraste blocos para cá'}
        </div>
      )}
    </>
  );
}

/**
 * Linha de inserção: alvo do arrastar e soltar (novo bloco ou mover). A de "antes do
 * bloco" fica sobreposta à borda superior do bloco (não ocupa espaço no grid); a do fim
 * do contêiner
 * só existe durante o arraste.
 */
function DropZone({
  parentId,
  index,
  end,
}: {
  parentId: string;
  index: number;
  end?: boolean;
}) {
  const { source } = useDragOperation();
  const { ref, isDropTarget } = useDroppable({
    id: `dz:${parentId}:${index}`,
    data: { parentId, index },
  });
  if (end && !source) return null;
  return (
    <div
      ref={ref}
      className={end ? css.dropZone : css.dropZoneOverlay}
      data-active={!!source}
      data-over={isDropTarget}
      aria-hidden
    />
  );
}

function CanvasBlock({
  node,
  index,
  parentId,
  types,
  locale,
  editable,
}: {
  node: BlockNode;
  index: number;
  parentId: string;
  types: Map<string, BlockType>;
  locale: string;
  editable: boolean;
}) {
  const selected = useEditor((state) => state.selected === node.id);
  const select = useEditor((state) => state.select);
  const blockType = types.get(node.type);
  const { ref, handleRef, isDragSource } = useDraggable({
    id: node.id,
    data: { kind: 'move', id: node.id },
    disabled: !!node.locked || !editable,
  });
  const children = blockType?.isContainer ? (
    <Nodes
      nodes={node.children ?? []}
      parentId={node.id}
      types={types}
      locale={locale}
      editable={editable}
    />
  ) : null;
  return (
    <div
      ref={ref}
      data-b={node.id}
      className={css.block}
      data-selected={selected}
      data-dragging={isDragSource}
      style={node.hidden ? { opacity: 0.4 } : undefined}
      onClick={(event) => {
        event.stopPropagation();
        select(node.id);
      }}
    >
      <DropZone parentId={parentId} index={index} />
      <span className={css.blockLabel}>
        {!node.locked && editable && (
          <button
            ref={handleRef}
            className={css.handle}
            aria-label={`Arrastar ${blockType?.name ?? node.type}`}
            title="Arrastar"
          >
            <GripVertical aria-hidden />
          </button>
        )}
        {blockType?.name ?? node.type}
        {node.locked ? ' · travado' : ''}
        {node.hidden ? ' · oculto' : ''}
      </span>
      <Preview node={node} blockType={blockType} locale={locale}>
        {children}
      </Preview>
    </div>
  );
}

/** Valores do tema para a moldura do canvas; sem tema, valem os padrões do site. */
const themeStyle = (tokens?: ThemeTokens | null) =>
  ({ ...themeVariables(tokens), colorScheme: themeColorScheme(tokens) }) as CSSProperties;

export interface SiteRegions {
  header: BlockNode[];
  main: BlockNode[];
  footer: BlockNode[];
}

/**
 * A página como no site (cabeçalho, conteúdo e rodapé), só para olhar: sem seleção nem
 * arrastar.
 * Usada na prévia do tema.
 */
export function StaticCanvas({
  regions,
  types,
  locale,
  tokens,
}: {
  regions: SiteRegions;
  types: Map<string, BlockType>;
  locale: string;
  tokens: ThemeTokens;
}) {
  const layoutCss = useMemo(
    () =>
      Object.entries(regions)
        .map(([region, tree]) =>
          buildLayoutCss(tree, DEFAULT_BREAKPOINTS, {
            root: `[data-region="${region}"]`,
            query: 'container',
            containerName: 'cms',
          }),
        )
        .join('\n'),
    [regions],
  );
  const render = (nodes: BlockNode[]) => renderStatic(nodes, types, locale);
  return (
    <div className={css.frame} style={themeStyle(tokens)} inert>
      <style>{layoutCss}</style>
      <div className={css.siteHeader} data-region="header">
        {render(regions.header)}
      </div>
      <div data-region="main" data-cms-root>
        {render(regions.main)}
      </div>
      <div className={css.siteFooter} data-region="footer">
        {render(regions.footer)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ prévias */

const SPACING: Record<string, string> = {
  NONE: '0',
  SM: 'var(--cms-space-md)',
  MD: 'var(--cms-space-lg)',
  LG: 'var(--cms-space-xl)',
};
const BACKGROUND: Record<string, React.CSSProperties> = {
  NONE: {},
  SURFACE: { background: 'var(--cms-color-surface)' },
  PRIMARY: {
    background: 'var(--cms-color-primary)',
    color: 'var(--cms-color-on-primary)',
  },
};
/** Altura da imagem da marca (igual a NavBar.astro no site). */
const BRAND_HEIGHT: Record<string, number> = { SM: 28, MD: 40, LG: 56 };
const contextOf = (locale: string) => ({
  siteId: '',
  locale,
  mode: 'canvas' as const,
  routeParams: {},
});

function Preview({
  node,
  blockType,
  locale,
  children,
}: {
  node: BlockNode;
  blockType?: BlockType;
  locale: string;
  children: ReactNode;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const props = node.props as Record<string, any>;
  switch (node.type) {
    case 'SECTION':
      return (
        <section
          style={{
            padding: `${SPACING[props.spacing ?? 'MD']} 0`,
            ...(BACKGROUND[props.background ?? 'NONE'] ?? {}),
          }}
        >
          <div
            data-slot="children"
            data-slot-of={node.id}
            style={
              props.width === 'FULL'
                ? undefined
                : {
                    maxWidth: 'var(--cms-container)',
                    margin: '0 auto',
                    padding: '0 var(--cms-space-md)',
                  }
            }
          >
            {children}
          </div>
        </section>
      );
    case 'HEADING': {
      const level = Math.min(4, Math.max(1, Number(props.level) || 2));
      const Tag = `h${level}` as 'h2';
      return (
        <Tag style={{ margin: 0, lineHeight: 1.2 }}>
          {props.text || <em style={{ opacity: 0.5 }}>Título vazio</em>}
        </Tag>
      );
    }
    case 'RICH_TEXT':
      return (
        <div style={{ maxWidth: '72ch' }}>
          {String(props.text ?? '')
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((part, i) => (
              <p key={i}>{part}</p>
            ))}
        </div>
      );
    case 'IMAGE':
      return props.src ? (
        <img
          src={props.src}
          alt={props.alt ?? ''}
          style={{
            display: 'block',
            width: '100%',
            borderRadius: 'var(--cms-radius)',
            aspectRatio:
              props.aspectRatio && props.aspectRatio !== 'AUTO'
                ? props.aspectRatio
                : undefined,
            objectFit: 'cover',
          }}
        />
      ) : (
        <div className={css.emptyContainer}>Escolha a imagem em Propriedades</div>
      );
    case 'BUTTON':
      return (
        <a
          href={props.href ?? '#'}
          style={{
            display: 'inline-block',
            padding: '10px 18px',
            borderRadius: 'var(--cms-radius)',
            fontWeight: 500,
            textDecoration: 'none',
            border: '1px solid var(--cms-color-primary)',
            ...(props.variant === 'SECONDARY'
              ? { color: 'var(--cms-color-primary)' }
              : {
                  background: 'var(--cms-color-primary)',
                  color: 'var(--cms-color-on-primary)',
                }),
          }}
        >
          {props.label || 'Botão'}
        </a>
      );
    case 'NAV_BAR': {
      const links = String(props.links ?? '')
        .split('\n')
        .map((line) => line.split('|').map((part) => part.trim()))
        .filter(([label, href]) => label && href);
      const align =
        (
          { START: 'flex-start', CENTER: 'center', END: 'flex-end' } as Record<
            string,
            string
          >
        )[props.align] ?? 'space-between';
      return (
        <nav
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--cms-space-md)',
            flexWrap: 'wrap',
            minHeight: 48,
            justifyContent: align,
          }}
        >
          {(props.brandImage || props.brand) && (
            <strong
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 'var(--cms-space-sm)',
                fontSize: 'var(--cms-font-lg)',
                fontWeight: 700,
              }}
            >
              {props.brandImage && (
                <img
                  src={props.brandImage}
                  alt={props.showBrandName ? '' : (props.brand ?? '')}
                  style={{
                    display: 'block',
                    width: 'auto',
                    height: BRAND_HEIGHT[props.brandSize] ?? BRAND_HEIGHT.MD,
                    objectFit: 'contain',
                  }}
                />
              )}
              {(!props.brandImage || props.showBrandName) && props.brand}
            </strong>
          )}
          <span style={{ display: 'flex', gap: 'var(--cms-space-md)', flexWrap: 'wrap' }}>
            {links.map(([label], i) => (
              <span key={i} style={{ fontWeight: 500 }}>
                {label}
              </span>
            ))}
          </span>
        </nav>
      );
    }
    case 'SLOT':
      return (
        <div
          data-slot="children"
          data-slot-of={node.id}
          style={{ outline: '1px dashed var(--cms-color-border)', outlineOffset: 4 }}
        >
          {children}
        </div>
      );
    case 'FRAGMENT_REF':
      return <FragmentPreview code={String(props.fragmentCode ?? '')} locale={locale} />;
    default:
      if (blockType && blockType.rendererKey?.startsWith('backend:'))
        return <BackendPreview node={node} locale={locale} />;
      return <PluginPreview node={node} blockType={blockType} locale={locale} />;
  }
}

/** Blocos só para olhar, sem seleção nem arrastar. */
const renderStatic = (
  nodes: BlockNode[],
  types: Map<string, BlockType>,
  locale: string,
): ReactNode =>
  nodes
    .filter((node) => !node.hidden)
    .map((node) => (
      <div key={node.id} data-b={node.id}>
        <Preview node={node} blockType={types.get(node.type)} locale={locale}>
          {node.children?.length ? renderStatic(node.children, types, locale) : null}
        </Preview>
      </div>
    ));

// fragmentos podem apontar uns para os outros; a prévia para no terceiro nível
const FragmentDepth = createContext(0);
/**
 * Conteúdo publicado do fragmento, como aparece no site. A edição dele é em Fragmentos.
 */
function FragmentPreview({ code, locale }: { code: string; locale: string }) {
  const depth = useContext(FragmentDepth);
  const fragments = useFragments();
  const fragment = fragments.data?.items.find((candidate) => candidate.code === code);
  const versionId = depth < 3 ? fragment?.publishedVersion?.id : undefined;
  const types = useQuery({
    queryKey: ['block-types'],
    queryFn: () => api<BlockType[]>('/block-types'),
  });
  const version = useQuery({
    queryKey: ['version', 'fragment', versionId],
    enabled: !!versionId,
    queryFn: () => api<Version>(`/versions/fragment/${versionId}`),
  });
  const tree = version.data?.document.tree;
  const layoutCss = useMemo(
    () =>
      tree
        ? buildLayoutCss(tree, DEFAULT_BREAKPOINTS, {
            root: `[data-fragment-preview="${versionId}"]`,
            query: 'container',
            containerName: 'cms',
          })
        : '',
    [tree, versionId],
  );
  if (!code)
    return <div className={css.emptyContainer}>Escolha o fragmento em Propriedades</div>;
  if (fragments.isLoading || version.isLoading)
    return <div className={css.emptyContainer}>Carregando fragmento…</div>;
  if (!fragment)
    return (
      <div className={css.emptyContainer}>
        Este fragmento não existe mais. Escolha outro em Propriedades
      </div>
    );
  if (!tree || !types.data)
    return (
      <div className={css.emptyContainer}>
        {fragment.name}:{' '}
        {fragment.publishedVersion
          ? 'sem prévia'
          : 'publique o fragmento para ele aparecer aqui e no site'}
      </div>
    );
  return (
    <FragmentDepth.Provider value={depth + 1}>
      <style>{layoutCss}</style>
      <div data-fragment-preview={versionId} inert>
        {renderStatic(
          tree,
          new Map(types.data.map((blockType) => [blockType.code, blockType])),
          locale,
        )}
      </div>
    </FragmentDepth.Provider>
  );
}

/**
 * Dados de exemplo da fonte do bloco (parâmetros de exemplo da fonte, como na
 * pré-visualização do admin).
 */
function useBlockData(node: BlockNode) {
  return useQuery({
    queryKey: ['ds-preview', node.dataSourceId],
    enabled: !!node.dataSourceId,
    staleTime: 60_000,
    queryFn: async () => {
      const result = await api<Record<string, unknown>>(
        `/data-sources/${node.dataSourceId}/preview`,
        { method: 'POST', body: { useSampleParams: true } },
      );
      return 'item' in result ? result.item : result;
    },
  });
}

function PluginPreview({
  node,
  blockType,
  locale,
}: {
  node: BlockNode;
  blockType?: BlockType;
  locale: string;
}) {
  const data = useBlockData(node);
  const Component = blockType ? pluginBlocks[blockType.rendererKey] : undefined;
  if (!Component)
    return (
      <div className={css.emptyContainer}>
        {blockType?.name ?? node.type}: sem prévia no editor
      </div>
    );
  if (node.dataSourceId && data.isLoading)
    return <div className={css.emptyContainer}>Carregando dados de exemplo…</div>;
  if (data.error)
    return (
      <div className={css.emptyContainer}>
        Fonte de dados indisponível: {(data.error as Error).message}
      </div>
    );
  return (
    <Component
      id={node.id}
      props={node.props}
      data={data.data ?? undefined}
      ctx={contextOf(locale)}
    />
  );
}

function BackendPreview({ node, locale }: { node: BlockNode; locale: string }) {
  const data = useBlockData(node);
  const html = useQuery({
    queryKey: ['render-block', node.type, JSON.stringify(node.props), data.data],
    staleTime: 15_000,
    queryFn: () =>
      api<{ html: string }>('/blocks/render', {
        method: 'POST',
        body: {
          blockType: node.type,
          props: node.props,
          data: data.data ?? null,
          locale,
        },
      }),
  });
  if (html.isLoading)
    return <div className={css.emptyContainer}>Gerando prévia no backend do plugin…</div>;
  if (!html.data?.html)
    return <div className={css.emptyContainer}>O backend do plugin não respondeu</div>;
  // HTML já sanitizado pelo plugin-service (mesma regra do site)
  return (
    <div className="plugin-html" dangerouslySetInnerHTML={{ __html: html.data.html }} />
  );
}
