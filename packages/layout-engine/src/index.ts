/**
 * @cms/layout-engine — gera o CSS de layout responsivo de uma árvore de blocos.
 * O mesmo código roda no content-service (na publicação, CSS salvo no snapshot) e no canvas do editor
 * (recalculado no navegador a cada alteração), então o que o editor mostra é o que o site entrega.
 * Função pura: sem acesso a rede, disco ou DOM.
 */

export interface Breakpoint {
  code: string;          // xs, sm, md, lg, xl
  minWidthPx: number;
  gridColumns: number;
  containerMaxPx?: number | null;
}

export interface BlockLayout {
  colStart?: number | null;
  colSpan?: number | null;
  order?: number | null;
  visible?: boolean | null;
  alignSelf?: string | null;
  justifySelf?: string | null;
}

export interface LayoutNode {
  id: string;
  /** Layout por código de breakpoint. Breakpoints sem valor herdam do anterior (mobile first). */
  layout?: Record<string, BlockLayout | undefined>;
  hidden?: boolean;
  children?: LayoutNode[];
}

const SAFE_ALIGN = new Set(['start', 'end', 'center', 'stretch']);
const clean = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');
const sel = (id: string) => `[data-b="${clean(id)}"]`;
/** Área onde um contêiner coloca os filhos (o componente marca com data-slot-of="<id do bloco>"). */
const slotSel = (id: string) => `[data-slot-of="${clean(id)}"]`;

function declFor(l: BlockLayout, columns: number): string[] {
  const out: string[] = [];
  if (l.visible === false) {
    out.push('display:none');
    return out;
  }
  if (l.colSpan != null || l.colStart != null) {
    const span = Math.max(1, Math.min(columns, l.colSpan ?? columns));
    const start = l.colStart != null ? Math.max(1, Math.min(columns, l.colStart)) : null;
    out.push(start != null ? `grid-column:${start} / span ${Math.min(span, columns - start + 1)}` : `grid-column:span ${span}`);
  }
  if (l.order != null && Number.isFinite(l.order)) out.push(`order:${Math.trunc(l.order)}`);
  if (l.alignSelf && SAFE_ALIGN.has(l.alignSelf)) out.push(`align-self:${l.alignSelf}`);
  if (l.justifySelf && SAFE_ALIGN.has(l.justifySelf)) out.push(`justify-self:${l.justifySelf}`);
  return out;
}

/**
 * Gera o CSS. Cada contêiner (a raiz `[data-cms-root]` e as áreas `[data-slot-of]`) vira um grid com as colunas do breakpoint;
 * `opts.root` troca o seletor da raiz (fragmentos usam `[data-fragment="header"]`);
 * cada bloco recebe posição, ordem e visibilidade por breakpoint, dentro de @media (min-width).
 */
export interface LayoutCssOptions {
  /** Seletor da raiz (padrão [data-cms-root]; fragmentos usam [data-fragment="header"]). */
  root?: string;
  /**
   * 'media' (site): @media pela largura da janela. 'container' (canvas do editor): @container pela largura do
   * contêiner de nome `containerName`, para simular celular/tablet/desktop dentro do admin.
   */
  query?: 'media' | 'container';
  containerName?: string;
}

export function buildLayoutCss(tree: LayoutNode[], breakpoints: Breakpoint[], opts: LayoutCssOptions = {}): string {
  const bps = [...breakpoints].sort((a, b) => a.minWidthPx - b.minWidthPx);
  if (bps.length === 0) return '';
  const rules = new Map<string, string[]>(); // breakpoint -> regras
  for (const bp of bps) rules.set(bp.code, []);

  const containers: string[] = [opts.root ?? '[data-cms-root]'];
  const visit = (nodes: LayoutNode[]) => {
    for (const n of nodes) {
      if (n.children && n.children.length > 0) containers.push(slotSel(n.id));
      if (n.hidden) {
        rules.get(bps[0].code)!.push(`${sel(n.id)}{display:none}`);
      } else {
        for (const bp of bps) {
          const l = n.layout?.[bp.code];
          if (!l) continue; // herda do breakpoint anterior
          const d = declFor(l, bp.gridColumns);
          if (d.length) rules.get(bp.code)!.push(`${sel(n.id)}{${d.join(';')}}`);
        }
      }
      if (n.children) visit(n.children);
    }
  };
  visit(tree);

  const base = bps[0];
  const all = containers.join(',');
  const parts: string[] = [
    `${all}{display:grid;grid-template-columns:repeat(${base.gridColumns},minmax(0,1fr));gap:var(--cms-gap,1rem)}`,
    `${containers.map((c) => `${c}>*`).join(',')}{grid-column:1 / -1;min-width:0}`,
    ...rules.get(base.code)!,
  ];
  for (const bp of bps.slice(1)) {
    const inner: string[] = [];
    const prev = bps[bps.indexOf(bp) - 1];
    if (bp.gridColumns !== prev.gridColumns) {
      inner.push(`${all}{grid-template-columns:repeat(${bp.gridColumns},minmax(0,1fr))}`);
    }
    inner.push(...rules.get(bp.code)!);
    const at = opts.query === 'container' ? `@container ${opts.containerName ?? 'cms'} (min-width:${bp.minWidthPx}px)` : `@media (min-width:${bp.minWidthPx}px)`;
    if (inner.length) parts.push(`${at}{${inner.join('')}}`);
  }
  return parts.join('\n');
}

export const DEFAULT_BREAKPOINTS: Breakpoint[] = [
  { code: 'xs', minWidthPx: 0, gridColumns: 4 },
  { code: 'md', minWidthPx: 768, gridColumns: 8 },
  { code: 'lg', minWidthPx: 1024, gridColumns: 12, containerMaxPx: 1200 },
];
