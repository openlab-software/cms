/**
 * @cms/layout-engine — gera o CSS de layout responsivo de uma árvore de blocos.
 * O mesmo código roda no content-service (na publicação, CSS salvo no snapshot) e no
 * canvas do editor (recalculado no navegador a cada alteração), então o que o editor
 * mostra é o que
 * o site entrega.
 * Função pura: sem acesso a rede, disco ou DOM.
 */

export * from './placement.js';
export * from './theme.js';

export interface Breakpoint {
  code: string; // xs, sm, md, lg, xl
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
  /**
   * Layout por código de breakpoint. Breakpoints sem valor herdam do anterior (mobile
   * first).
   */
  layout?: Record<string, BlockLayout | undefined>;
  hidden?: boolean;
  children?: LayoutNode[];
}

const SAFE_ALIGN = new Set(['start', 'end', 'center', 'stretch']);
const clean = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');
const blockSelector = (id: string) => `[data-b="${clean(id)}"]`;
/**
 * Área onde um contêiner coloca os filhos (o componente marca com data-slot-of="<id do
 * bloco>").
 */
const slotSelector = (id: string) => `[data-slot-of="${clean(id)}"]`;

function declFor(layout: BlockLayout, columns: number, hiddenBefore: boolean): string[] {
  const out: string[] = [];
  if (layout.visible === false) out.push('display:none');
  // volta a aparecer depois de escondido num tamanho menor
  else if (layout.visible && hiddenBefore) out.push('display:revert');
  if (layout.colSpan != null || layout.colStart != null) {
    const span = Math.max(1, Math.min(columns, layout.colSpan ?? columns));
    const start =
      layout.colStart != null ? Math.max(1, Math.min(columns, layout.colStart)) : null;
    out.push(
      start != null
        ? `grid-column:${start} / span ${Math.min(span, columns - start + 1)}`
        : `grid-column:span ${span}`,
    );
  }
  if (layout.order != null && Number.isFinite(layout.order))
    out.push(`order:${Math.trunc(layout.order)}`);
  if (layout.alignSelf && SAFE_ALIGN.has(layout.alignSelf))
    out.push(`align-self:${layout.alignSelf}`);
  if (layout.justifySelf && SAFE_ALIGN.has(layout.justifySelf))
    out.push(`justify-self:${layout.justifySelf}`);
  return out;
}

/**
 * Gera o CSS. Cada contêiner (a raiz `[data-cms-root]` e as áreas `[data-slot-of]`) vira
 * um grid com as colunas do breakpoint;
 * `opts.root` troca o seletor da raiz (fragmentos usam `[data-fragment="header"]`);
 * cada bloco recebe posição, ordem e visibilidade por breakpoint, dentro de @media
 * (min-width).
 */
export interface LayoutCssOptions {
  /**
   * Seletor da raiz (padrão [data-cms-root]; fragmentos usam [data-fragment="header"]).
   */
  root?: string;
  /**
   * 'media' (site): @media pela largura da janela. 'container' (canvas do editor):
   * @container pela largura do contêiner de nome `containerName`, para simular
   * celular/tablet/desktop
   * dentro do admin.
   */
  query?: 'media' | 'container';
  containerName?: string;
}

export function buildLayoutCss(
  tree: LayoutNode[],
  breakpoints: Breakpoint[],
  options: LayoutCssOptions = {},
): string {
  const sortedBreakpoints = [...breakpoints].sort(
    (left, right) => left.minWidthPx - right.minWidthPx,
  );
  if (sortedBreakpoints.length === 0) return '';
  const rules = new Map<string, string[]>(); // breakpoint -> regras
  for (const breakpoint of sortedBreakpoints) rules.set(breakpoint.code, []);

  const containers: string[] = [options.root ?? '[data-cms-root]'];
  const visit = (nodes: LayoutNode[]) => {
    for (const node of nodes) {
      if (node.children && node.children.length > 0)
        containers.push(slotSelector(node.id));
      if (node.hidden) {
        rules
          .get(sortedBreakpoints[0].code)!
          .push(`${blockSelector(node.id)}{display:none}`);
      } else {
        let hidden = false;
        for (const breakpoint of sortedBreakpoints) {
          const layout = node.layout?.[breakpoint.code];
          if (!layout) continue; // herda do breakpoint anterior
          const declarations = declFor(layout, breakpoint.gridColumns, hidden);
          if (layout.visible != null) hidden = !layout.visible;
          if (declarations.length)
            rules
              .get(breakpoint.code)!
              .push(`${blockSelector(node.id)}{${declarations.join(';')}}`);
        }
      }
      if (node.children) visit(node.children);
    }
  };
  visit(tree);

  const base = sortedBreakpoints[0];
  const all = containers.join(',');
  const children = containers.map((container) => `${container}>*`).join(',');
  const parts: string[] = [
    `${all}{display:grid;grid-template-columns:repeat(${base.gridColumns}` +
      ',minmax(0,1fr));gap:var(--cms-gap,1rem)}',
    `${children}{grid-column:1 / -1;min-width:0}`,
    ...rules.get(base.code)!,
  ];
  for (const breakpoint of sortedBreakpoints.slice(1)) {
    const inner: string[] = [];
    const previous = sortedBreakpoints[sortedBreakpoints.indexOf(breakpoint) - 1];
    if (breakpoint.gridColumns !== previous.gridColumns) {
      inner.push(
        `${all}{grid-template-columns:repeat(${breakpoint.gridColumns},minmax(0,1fr))}`,
      );
    }
    inner.push(...rules.get(breakpoint.code)!);
    const at =
      options.query === 'container'
        ? `@container ${options.containerName ?? 'cms'} (min-width:` +
          `${breakpoint.minWidthPx}px)`
        : `@media (min-width:${breakpoint.minWidthPx}px)`;
    if (inner.length) parts.push(`${at}{${inner.join('')}}`);
  }
  return parts.join('\n');
}

export const DEFAULT_BREAKPOINTS: Breakpoint[] = [
  { code: 'xs', minWidthPx: 0, gridColumns: 4 },
  { code: 'md', minWidthPx: 768, gridColumns: 8 },
  { code: 'lg', minWidthPx: 1024, gridColumns: 12, containerMaxPx: 1200 },
];
