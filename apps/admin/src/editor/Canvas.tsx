import { useDraggable, useDragOperation, useDroppable } from '@dnd-kit/react';
import { useQuery } from '@tanstack/react-query';
import { buildLayoutCss, DEFAULT_BREAKPOINTS } from '@cms/layout-engine';
import { GripVertical } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { pluginBlocks } from '../generated/pluginBlocks';
import { api, type BlockNode, type BlockType } from '../lib/api';
import * as css from './editor.css';
import { ROOT, useEditor } from './store';

/**
 * Canvas do editor: mesma árvore e o MESMO CSS de layout do site (gerado por @cms/layout-engine), só que com
 * @container em vez de @media — assim celular, tablet e desktop são simulados pela largura da moldura.
 * Blocos do core têm uma prévia em React equivalente ao componente Astro; blocos de plugins usam o próprio
 * componente do plugin; blocos renderizados por backend pedem o HTML ao BFF.
 */
export function Canvas({ types, locale, editable }: { types: Map<string, BlockType>; locale: string; editable: boolean }) {
  const doc = useEditor((s) => s.doc);
  const select = useEditor((s) => s.select);
  const layoutCss = useMemo(() => (doc ? buildLayoutCss(doc.tree, DEFAULT_BREAKPOINTS, { query: 'container', containerName: 'cms' }) : ''), [doc]);
  if (!doc) return null;
  return (
    <div className={css.frame} onClickCapture={(e) => {
      // no canvas, links e botões dos blocos não navegam
      if ((e.target as HTMLElement).closest('a, button[type="submit"], form')) e.preventDefault();
    }} onClick={(e) => { if (e.target === e.currentTarget) select(null); }}>
      <style>{layoutCss}</style>
      <div data-cms-root data-empty={doc.tree.length === 0 || undefined}>
        <Nodes nodes={doc.tree} parentId={ROOT} types={types} locale={locale} editable={editable} />
      </div>
    </div>
  );
}

function Nodes({ nodes, parentId, types, locale, editable }: { nodes: BlockNode[]; parentId: string; types: Map<string, BlockType>; locale: string; editable: boolean }) {
  return (
    <>
      {nodes.map((n, i) => <CanvasBlock key={n.id} n={n} index={i} parentId={parentId} types={types} locale={locale} editable={editable} />)}
      <DropZone parentId={parentId} index={nodes.length} end />
      {nodes.length === 0 && <div className={css.emptyContainer}>{!editable ? 'Nenhum bloco' : parentId === ROOT ? 'Página vazia. Arraste um bloco para cá ou clique nele na lista de blocos.' : 'Arraste blocos para cá'}</div>}
    </>
  );
}

/**
 * Linha de inserção: alvo do arrastar e soltar (novo bloco ou mover). A de "antes do bloco" fica sobreposta à borda
 * superior do bloco (não ocupa espaço no grid); a do fim do contêiner só existe durante o arraste.
 */
function DropZone({ parentId, index, end }: { parentId: string; index: number; end?: boolean }) {
  const { source } = useDragOperation();
  const { ref, isDropTarget } = useDroppable({ id: `dz:${parentId}:${index}`, data: { parentId, index } });
  if (end && !source) return null;
  return <div ref={ref} className={end ? css.dropZone : css.dropZoneOverlay} data-active={!!source} data-over={isDropTarget} aria-hidden />;
}

function CanvasBlock({ n, index, parentId, types, locale, editable }: { n: BlockNode; index: number; parentId: string; types: Map<string, BlockType>; locale: string; editable: boolean }) {
  const selected = useEditor((s) => s.selected === n.id);
  const select = useEditor((s) => s.select);
  const t = types.get(n.type);
  const { ref, handleRef, isDragSource } = useDraggable({ id: n.id, data: { kind: 'move', id: n.id }, disabled: !!n.locked || !editable });
  const children = t?.isContainer ? <Nodes nodes={n.children ?? []} parentId={n.id} types={types} locale={locale} editable={editable} /> : null;
  return (
    <div ref={ref} data-b={n.id} className={css.block} data-selected={selected} data-dragging={isDragSource}
      style={n.hidden ? { opacity: 0.4 } : undefined}
      onClick={(e) => { e.stopPropagation(); select(n.id); }}>
      <DropZone parentId={parentId} index={index} />
      <span className={css.blockLabel}>
        {!n.locked && editable && <button ref={handleRef} className={css.handle} aria-label={`Arrastar ${t?.name ?? n.type}`} title="Arrastar"><GripVertical aria-hidden /></button>}
        {t?.name ?? n.type}{n.locked ? ' · travado' : ''}{n.hidden ? ' · oculto' : ''}
      </span>
      <Preview n={n} t={t} locale={locale}>{children}</Preview>
    </div>
  );
}

/* ------------------------------------------------------------------ prévias */

const SPACING: Record<string, string> = { NONE: '0', SM: '16px', MD: '32px', LG: '64px' };
const BG: Record<string, React.CSSProperties> = { NONE: {}, SURFACE: { background: 'var(--cms-color-surface)' }, PRIMARY: { background: 'var(--cms-color-primary)', color: 'var(--cms-color-on-primary)' } };
const ctxOf = (locale: string) => ({ siteId: '', locale, mode: 'canvas' as const, routeParams: {} });

function Preview({ n, t, locale, children }: { n: BlockNode; t?: BlockType; locale: string; children: ReactNode }) {
  const p = n.props as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  switch (n.type) {
    case 'SECTION':
      return (
        <section style={{ padding: `${SPACING[p.spacing ?? 'MD']} 0`, ...(BG[p.background ?? 'NONE'] ?? {}) }}>
          <div data-slot="children" data-slot-of={n.id} style={p.width === 'FULL' ? undefined : { maxWidth: 1200, margin: '0 auto', padding: '0 16px' }}>{children}</div>
        </section>
      );
    case 'HEADING': {
      const level = Math.min(4, Math.max(1, Number(p.level) || 2));
      const Tag = `h${level}` as 'h2';
      return <Tag style={{ margin: 0, lineHeight: 1.2 }}>{p.text || <em style={{ opacity: 0.5 }}>Título vazio</em>}</Tag>;
    }
    case 'RICH_TEXT':
      return <div style={{ maxWidth: '72ch' }}>{String(p.text ?? '').split(/\n\s*\n/).filter(Boolean).map((x, i) => <p key={i}>{x}</p>)}</div>;
    case 'IMAGE':
      return p.src ? <img src={p.src} alt={p.alt ?? ''} style={{ display: 'block', width: '100%', borderRadius: 'var(--cms-radius)', aspectRatio: p.aspectRatio && p.aspectRatio !== 'AUTO' ? p.aspectRatio : undefined, objectFit: 'cover' }} />
        : <div className={css.emptyContainer}>Imagem sem URL</div>;
    case 'BUTTON':
      return (
        <a href={p.href ?? '#'} style={{
          display: 'inline-block', padding: '10px 18px', borderRadius: 'var(--cms-radius)', fontWeight: 500, textDecoration: 'none', border: '1px solid var(--cms-color-primary)',
          ...(p.variant === 'SECONDARY' ? { color: 'var(--cms-color-primary)' } : { background: 'var(--cms-color-primary)', color: 'var(--cms-color-on-primary)' }),
        }}>{p.label || 'Botão'}</a>
      );
    case 'NAV_BAR': {
      const links = String(p.links ?? '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([a, b]) => a && b);
      const align = ({ START: 'flex-start', CENTER: 'center', END: 'flex-end' } as Record<string, string>)[p.align] ?? 'space-between';
      return (
        <nav style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', minHeight: 48, justifyContent: align }}>
          {p.brand && <strong style={{ fontSize: 'var(--cms-font-lg)' }}>{p.brand}</strong>}
          <span style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{links.map(([label], i) => <span key={i} style={{ fontWeight: 500 }}>{label}</span>)}</span>
        </nav>
      );
    }
    case 'SLOT':
      return <div data-slot="children" data-slot-of={n.id} style={{ outline: '1px dashed var(--cms-color-border)', outlineOffset: 4 }}>{children}</div>;
    case 'FRAGMENT_REF':
      return <div className={css.emptyContainer}>Fragmento “{p.fragmentCode}” (editado em Fragmentos)</div>;
    default:
      if (t && t.rendererKey?.startsWith('backend:')) return <BackendPreview n={n} locale={locale} />;
      return <PluginPreview n={n} t={t} locale={locale} />;
  }
}

/** Dados de exemplo da fonte do bloco (parâmetros de exemplo da fonte, como na pré-visualização do admin). */
function useBlockData(n: BlockNode) {
  return useQuery({
    queryKey: ['ds-preview', n.dataSourceId],
    enabled: !!n.dataSourceId,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await api<Record<string, unknown>>(`/data-sources/${n.dataSourceId}/preview`, { method: 'POST', body: { useSampleParams: true } });
      return 'item' in r ? r.item : r;
    },
  });
}

function PluginPreview({ n, t, locale }: { n: BlockNode; t?: BlockType; locale: string }) {
  const data = useBlockData(n);
  const C = t ? pluginBlocks[t.rendererKey] : undefined;
  if (!C) return <div className={css.emptyContainer}>{t?.name ?? n.type}: sem prévia no editor</div>;
  if (n.dataSourceId && data.isLoading) return <div className={css.emptyContainer}>Carregando dados de exemplo…</div>;
  if (data.error) return <div className={css.emptyContainer}>Fonte de dados indisponível: {(data.error as Error).message}</div>;
  return <C id={n.id} props={n.props} data={data.data ?? undefined} ctx={ctxOf(locale)} />;
}

function BackendPreview({ n, locale }: { n: BlockNode; locale: string }) {
  const data = useBlockData(n);
  const html = useQuery({
    queryKey: ['render-block', n.type, JSON.stringify(n.props), data.data],
    staleTime: 15_000,
    queryFn: () => api<{ html: string }>('/blocks/render', { method: 'POST', body: { blockType: n.type, props: n.props, data: data.data ?? null, locale } }),
  });
  if (html.isLoading) return <div className={css.emptyContainer}>Gerando prévia no backend do plugin…</div>;
  if (!html.data?.html) return <div className={css.emptyContainer}>O backend do plugin não respondeu</div>;
  // HTML já sanitizado pelo plugin-service (mesma regra do site)
  return <div className="plugin-html" dangerouslySetInnerHTML={{ __html: html.data.html }} />;
}
