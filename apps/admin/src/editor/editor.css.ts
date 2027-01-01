import { globalStyle, keyframes, style, styleVariants } from '@vanilla-extract/css';
import { alpha } from '@/ui/alpha';
import { darkRegion, focusRing, shadow, statusColors, tokens } from '@/ui/theme.css';

/**
 * Abaixo desta largura os painéis viram gavetas sobre o canvas (mesmo valor em
 * Editor.tsx).
 */
const NARROW = '(max-width: 1100px)';
const COMPACT = '(max-width: 760px)';

/*
 * ------------------------------------------------------------------ estrutura: barra no
 * topo, blocos | canvas | propriedades
 */
export const layout = style({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  gridTemplateRows: 'auto auto minmax(0, 1fr) auto',
  height: '100dvh',
  overflow: 'hidden',
  position: 'relative',
  background: tokens.color.fog,
});
export const visuallyHidden = style({
  position: 'absolute',
  width: 1,
  height: 1,
  margin: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
});
export const topbar = style([
  darkRegion,
  {
    gridColumn: '1 / -1',
    gridRow: 1,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    alignItems: 'center',
    columnGap: tokens.space[4],
    minHeight: 52,
    padding: `0 ${tokens.space[3]}`,
    background: tokens.color.background,
    color: tokens.color.text,
    '@media': {
      [COMPACT]: {
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        rowGap: tokens.space[2],
        padding: tokens.space[2],
      },
    },
  },
]);
const zone = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  minWidth: 0,
});
export const zoneStart = style([zone]);
export const zoneCenter = style([
  zone,
  {
    justifyContent: 'center',
    '@media': {
      [COMPACT]: { gridColumn: '1 / -1', gridRow: 2, justifyContent: 'space-between' },
    },
  },
]);
export const zoneEnd = style([zone, { justifyContent: 'flex-end' }]);
export const divider = style({
  width: 1,
  height: 20,
  background: tokens.color.border,
  flexShrink: 0,
});
export const docTitle = style({ display: 'grid', minWidth: 0, lineHeight: 1.3 });
globalStyle(`${docTitle} > *`, {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle(`${docTitle} h1`, { fontSize: '0.875rem', lineHeight: 1.3 });
export const docMeta = style({ fontSize: '0.75rem', color: tokens.color.muted });
export const zoomValue = style({
  minWidth: '4ch',
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
});
export const status = style({
  fontSize: '0.75rem',
  color: tokens.color.muted,
  whiteSpace: 'nowrap',
  selectors: { '&[data-error="true"]': { color: tokens.color.danger } },
  '@media': {
    '(max-width: 1240px)': {
      selectors: { '&:not([data-error="true"])': { display: 'none' } },
    },
  },
});

export const messages = style({
  gridColumn: '1 / -1',
  gridRow: 2,
  display: 'grid',
  minWidth: 0,
});
export const message = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[3],
  minHeight: 40,
  padding: `${tokens.space[1]} ${tokens.space[4]}`,
  fontSize: '0.8125rem',
  background: statusColors.info.background,
  borderBottom: `1px solid ${statusColors.info.border}`,
  selectors: {
    '&[data-tone="error"]': {
      background: statusColors.danger.background,
      borderBottomColor: statusColors.danger.border,
      color: statusColors.danger.text,
    },
  },
});
export const messageText = style({ flex: 1, minWidth: 0, overflowWrap: 'anywhere' });

const side = style({
  gridRow: '3 / 5',
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
  background: tokens.color.surface,
  selectors: { '&[hidden]': { display: 'none' } },
  '@media': {
    [NARROW]: { zIndex: 20, maxWidth: 'calc(100vw - 48px)', boxShadow: shadow },
  },
});
export const left = style([
  side,
  {
    gridColumn: 1,
    width: 264,
    borderRight: `1px solid ${tokens.color.border}`,
    '@media': { [NARROW]: { gridColumn: '1 / -1', justifySelf: 'start' } },
  },
]);
export const right = style([
  side,
  {
    gridColumn: 3,
    width: 320,
    borderLeft: `1px solid ${tokens.color.border}`,
    '@media': { [NARROW]: { gridColumn: '1 / -1', justifySelf: 'end' } },
  },
]);
export const panelBody = style({
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  overscrollBehavior: 'contain',
  padding: tokens.space[4],
});
export const stack = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: tokens.space[4],
  alignContent: 'start',
});
export const plainFieldset = style({ border: 0, padding: 0, margin: 0, minWidth: 0 });

/* ------------------------------------------------------------------ canvas */
export const stage = style({
  gridColumn: 2,
  gridRow: 3,
  overflow: 'auto',
  padding: tokens.space[5],
  minWidth: 0,
  scrollbarGutter: 'stable',
  selectors: {
    '&[data-pan="ready"]': { cursor: 'grab' },
    '&[data-pan="moving"]': { cursor: 'grabbing' },
  },
  '@media': { [NARROW]: { gridColumn: '1 / -1' } },
});
/* Andando pelo canvas, os blocos não mudam o cursor nem acendem. */
globalStyle(`${stage}:is([data-pan="ready"], [data-pan="moving"]) *`, {
  cursor: 'inherit',
  pointerEvents: 'none',
});
/* O clique direito vale no canvas inteiro, não só em cima dos blocos. */
export const menuArea = style({ minHeight: '100%' });
/* Onde a seleção está na página. */
export const pathBar = style({
  gridColumn: 2,
  gridRow: 4,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[3],
  minWidth: 0,
  minHeight: 36,
  padding: `0 ${tokens.space[2]}`,
  background: tokens.color.surface,
  borderTop: `1px solid ${tokens.color.border}`,
  fontSize: '0.75rem',
  color: tokens.color.muted,
  '@media': { [NARROW]: { gridColumn: '1 / -1' } },
});
export const path = style({
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  overflow: 'hidden',
});
globalStyle(`${path} li`, { display: 'flex', alignItems: 'center', minWidth: 0 });
globalStyle(`${path} svg`, { flexShrink: 0 });
export const pathStep = style({
  minHeight: 28,
  maxWidth: 180,
  padding: `0 ${tokens.space[2]}`,
  border: 0,
  background: 'transparent',
  font: 'inherit',
  color: 'inherit',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  selectors: {
    '&:hover': { background: tokens.color.fog, color: tokens.color.text },
    '&:focus-visible': { outline: `2px solid ${tokens.color.ring}`, outlineOffset: -2 },
    '&[aria-current]': { color: tokens.color.text, fontWeight: 500 },
  },
});
export const pathHint = style({
  padding: `0 ${tokens.space[2]}`,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
export const stageToolbar = style({ marginBottom: tokens.space[4] });
export const scaled = style({ margin: '0 auto', position: 'relative' });
export const page = style({ transformOrigin: '0 0' });
export const frame = style({
  background: 'var(--cms-color-background)',
  boxShadow: `0 0 0 1px ${tokens.color.border}`,
  minHeight: 640,
  containerType: 'inline-size',
  containerName: 'cms',
  // na vertical fica visível: o rótulo do primeiro bloco sai acima da moldura
  overflowX: 'clip',
});

/*
 * Dentro do canvas valem as regras do site (apps/site/src/styles/theme.css.ts); os
 * valores --cms-* do tema entram por <Canvas/>.
 */
globalStyle(`${frame}`, {
  fontFamily: 'var(--cms-font-body)',
  color: 'var(--cms-color-text)',
  lineHeight: 1.55,
  fontSize: 'var(--cms-font-md)',
});
/*
 * Desfaz os títulos e parágrafos do admin; com :where, os estilos dos blocos continuam
 * vencendo.
 */
globalStyle(`:where(${frame}) :is(h1, h2, h3, h4)`, {
  fontFamily: 'var(--cms-font-heading)',
  fontWeight: 'var(--cms-font-heading-weight)',
});
for (const [tag, fontSize] of Object.entries({
  h1: '2em',
  h2: '1.5em',
  h3: '1.17em',
  h4: '1em',
}))
  globalStyle(`:where(${frame}) ${tag}`, { fontSize });
globalStyle(`:where(${frame}) p`, { margin: '1em 0' });
globalStyle(`:where(${frame}) img`, { maxWidth: '100%', height: 'auto' });

/*
 * `--inv` (definido em Stage.tsx) compensa a redução do canvas: contornos e rótulos ficam
 * do mesmo tamanho em qualquer zoom.
 */
const scaledPx = (pixels: number) => `calc(${pixels}px * var(--inv, 1))`;
export const block = style({
  position: 'relative',
  outline: `${scaledPx(1)} dashed transparent`,
  outlineOffset: scaledPx(-1),
  minHeight: 24,
  cursor: 'pointer',
  // clicar e arrastar escolhem blocos, não pedaços de texto
  userSelect: 'none',
  selectors: {
    '&:hover': { outlineColor: tokens.color.primary },
    '&[data-selected="true"]': {
      outline: `${scaledPx(2)} solid ${tokens.color.primary}`,
      outlineOffset: scaledPx(-2),
    },
    // o campo de texto já tem o próprio contorno
    '&[data-selected="true"][data-editing]': { outlineColor: 'transparent' },
    '&[data-movable]': { cursor: 'grab' },
    '&[data-dragging="true"]': { opacity: 0.35 },
  },
});
export const blockLabel = style({
  position: 'absolute',
  bottom: '100%',
  left: 0,
  zIndex: 3,
  display: 'none',
  alignItems: 'center',
  gap: scaledPx(4),
  fontSize: scaledPx(12),
  fontWeight: 500,
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
  padding: `${scaledPx(3)} ${scaledPx(8)}`,
  fontFamily: tokens.font,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
  selectors: {
    [[
      `${block}:hover:not(:has(${block}:hover)) > &`,
      `${block}[data-only]:not([data-editing]) > &`,
    ].join(', ')]: {
      display: 'flex',
    },
  },
});
export const handle = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  // alvo de 24px, sem aumentar o rótulo
  width: scaledPx(24),
  height: scaledPx(24),
  margin: `${scaledPx(-4)} 0 ${scaledPx(-4)} ${scaledPx(-8)}`,
  cursor: 'grab',
  border: 0,
  background: 'transparent',
  color: 'inherit',
  padding: 0,
  selectors: {
    '&:focus-visible': { outline: `${scaledPx(2)} solid ${tokens.color.onPrimary}` },
  },
});
globalStyle(`${handle} svg`, { width: scaledPx(14), height: scaledPx(14) });
/*
 * Durante o arraste, o destino é o único destaque: some o contorno de quem está sob o
 * ponteiro.
 */
globalStyle(`[data-block-drag] ${block}`, { outlineColor: 'transparent' });
globalStyle(`[data-block-drag] ${blockLabel}`, { display: 'none !important' });

/* ------------------------------------------------------------------ editar no canvas */
export const inlineText = style({
  position: 'absolute',
  zIndex: 6,
  boxSizing: 'border-box',
  margin: 0,
  border: 0,
  resize: 'none',
  overflow: 'hidden',
  background: 'transparent',
  caretColor: 'currentcolor',
  outline: `2px solid ${tokens.color.primary}`,
  outlineOffset: 4,
  selectors: {
    '&::selection': { background: alpha(tokens.color.primary, 30) },
  },
});
export const resizeHandle = style({
  position: 'absolute',
  zIndex: 4,
  top: 0,
  bottom: 0,
  right: scaledPx(-8),
  width: scaledPx(16),
  cursor: 'ew-resize',
  touchAction: 'none',
  selectors: {
    '&::after': {
      content: '',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: scaledPx(8),
      height: `min(${scaledPx(28)}, 100%)`,
      translate: '-50% -50%',
      background: tokens.color.surface,
      border: `${scaledPx(2)} solid ${tokens.color.primary}`,
      boxSizing: 'border-box',
    },
    '&:hover::after': { background: tokens.color.primary },
  },
});
globalStyle(`[data-block-drag] ${resizeHandle}`, { display: 'none' });
export const resizeValue = style({
  position: 'absolute',
  top: '50%',
  right: scaledPx(20),
  translate: '0 -50%',
  padding: `${scaledPx(3)} ${scaledPx(8)}`,
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
  fontFamily: tokens.font,
  fontSize: scaledPx(12),
  fontWeight: 500,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
});
export const columnGuides = style({
  position: 'absolute',
  zIndex: 1,
  display: 'grid',
  pointerEvents: 'none',
});
globalStyle(`${columnGuides} > span`, { background: alpha(tokens.color.primary, 8) });

/* ------------------------------------------------------------------ arrastar e soltar */
const appear = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
export const guides = style({
  position: 'absolute',
  inset: 0,
  zIndex: 5,
  pointerEvents: 'none',
  animation: `${appear} 140ms ease-out`,
});
/* Lugares possíveis: tracejados. O escolhido é a linha cheia de dropMark. */
export const guide = style({
  position: 'absolute',
  boxSizing: 'border-box',
  selectors: {
    '&[data-shape="horizontal"]': {
      borderTop: `2px dashed ${tokens.color.primary}`,
      translate: '0 -1px',
    },
    '&[data-shape="vertical"]': {
      borderLeft: `2px dashed ${tokens.color.primary}`,
      translate: '-1px 0',
    },
    '&[data-shape="container"]': {
      background: alpha(tokens.color.primary, 6),
      outline: `1px solid ${alpha(tokens.color.primary, 40)}`,
      outlineOffset: -1,
    },
    '&[data-shape="area"]': {
      border: `2px dashed ${tokens.color.primary}`,
      background: alpha(tokens.color.primary, 10),
    },
  },
});
/* Na Estrutura, os blocos que recebem outros dentro. */
globalStyle('[data-block-drag] [data-outline-id][data-container]', {
  outline: `1px dashed ${tokens.color.primary}`,
  outlineOffset: -1,
});
export const dropMarks = style({
  position: 'fixed',
  zIndex: 10,
  overflow: 'hidden',
  pointerEvents: 'none',
});
export const dropContainer = style({
  position: 'absolute',
  outline: `2px solid ${tokens.color.primary}`,
  outlineOffset: -2,
  background: alpha(tokens.color.primary, 8),
});
globalStyle(`${dropContainer} > span`, {
  position: 'absolute',
  top: 0,
  right: 0,
  padding: `2px ${tokens.space[2]}`,
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
  fontSize: '0.75rem',
  fontWeight: 500,
});
/* A linha tem contorno claro para aparecer sobre qualquer cor do tema do site. */
export const dropMark = style({
  position: 'absolute',
  boxSizing: 'border-box',
  selectors: {
    '&[data-shape="horizontal"]': { borderTop: `4px solid ${tokens.color.primary}` },
    '&[data-shape="vertical"]': { borderLeft: `4px solid ${tokens.color.primary}` },
    '&:not([data-shape="area"])': {
      outline: `1px solid ${tokens.color.surface}`,
      translate: '-2px 0',
    },
    '&[data-shape="horizontal"]:not([data-shape="area"])': { translate: '0 -2px' },
    '&[data-shape="area"]': {
      border: `2px solid ${tokens.color.primary}`,
      background: alpha(tokens.color.primary, 14),
    },
  },
});
export const dragCard = style([
  darkRegion,
  {
    position: 'fixed',
    top: 0,
    left: 0,
    zIndex: 40,
    display: 'grid',
    gap: 2,
    maxWidth: 260,
    padding: `${tokens.space[2]} ${tokens.space[3]}`,
    background: tokens.color.background,
    color: tokens.color.text,
    border: `1px solid ${tokens.color.border}`,
    boxShadow: shadow,
    fontSize: '0.8125rem',
    pointerEvents: 'none',
    selectors: { '&[data-state="ready"]': { borderColor: tokens.color.primary } },
  },
]);
export const dragName = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  fontWeight: 500,
});
export const dragPlace = style({
  fontSize: '0.75rem',
  color: tokens.color.muted,
  selectors: { [`${dragCard}[data-state="ready"] > &`]: { color: tokens.color.primary } },
});
globalStyle(`${frame} .plugin-html h2`, {
  margin: '0 0 var(--cms-space-sm)',
  fontSize: 'var(--cms-font-xl)',
});
globalStyle(`${frame} .plugin-html ul`, {
  listStyle: 'none',
  padding: 0,
  margin: 0,
  display: 'grid',
  gap: 'var(--cms-space-sm)',
});
globalStyle(`${frame} .plugin-html li`, {
  padding: 'var(--cms-space-sm) var(--cms-space-md)',
  background: 'var(--cms-color-surface)',
  border: '1px solid var(--cms-color-border)',
  borderRadius: 'var(--cms-radius)',
});
globalStyle(`${frame} .plugin-html time`, {
  color: 'var(--cms-color-muted)',
  fontSize: 'var(--cms-font-sm)',
  marginRight: 'var(--cms-space-sm)',
});
export const emptyContainer = style({
  border: `${scaledPx(1)} dashed ${tokens.color.border}`,
  padding: scaledPx(12),
  color: tokens.color.muted,
  fontSize: scaledPx(13),
  textAlign: 'center',
  fontFamily: tokens.font,
});
globalStyle(`[data-cms-root][data-empty] > ${emptyContainer}`, {
  padding: `${scaledPx(72)} ${scaledPx(24)}`,
  margin: scaledPx(24),
});

/*
 * ------------------------------------------------------------------ blocos e estrutura
 */
export const search = style({ position: 'relative' });
globalStyle(`${search} svg`, {
  position: 'absolute',
  left: 10,
  top: 10,
  color: tokens.color.muted,
  pointerEvents: 'none',
});
globalStyle(`${search} input`, { paddingLeft: 34 });
export const paletteGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: tokens.space[2],
});
export const paletteItem = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: tokens.space[2],
  minHeight: 80,
  padding: tokens.space[2],
  border: `1px solid ${tokens.color.border}`,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
  color: tokens.color.text,
  cursor: 'grab',
  font: 'inherit',
  fontSize: '0.75rem',
  lineHeight: 1.25,
  textAlign: 'center',
  overflowWrap: 'anywhere',
  userSelect: 'none',
  selectors: {
    '&:hover': { borderColor: tokens.color.primary, background: tokens.color.accent },
    '&:active': { cursor: 'grabbing' },
    '&:focus-visible': focusRing,
  },
});
// O arraste só começa se o alvo do ponteiro for o próprio botão.
globalStyle(`${paletteItem} > *`, { pointerEvents: 'none' });
globalStyle(`${paletteItem} svg`, { color: tokens.color.primary });
export const group = style({ display: 'grid', gap: tokens.space[2] });
export const sectionTitle = style({
  fontSize: '0.75rem',
  lineHeight: '1rem',
  fontWeight: 500,
  color: tokens.color.muted,
  margin: 0,
});
/* Ocupa o painel: solto abaixo do último item, o bloco vai para o fim. */
export const outline = style({ minHeight: '100%' });
/* Linha da Estrutura: abrir ou fechar, o bloco e o que se liga e desliga nele. */
export const outlineRow = style({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  minHeight: 32,
  color: tokens.color.text,
  fontSize: '0.8125rem',
  selectors: {
    '&:hover': { background: tokens.color.fog },
    '&[data-selected="true"]': {
      background: tokens.color.primary,
      color: tokens.color.onPrimary,
    },
    '&[data-dragging="true"]': { opacity: 0.35 },
  },
});
export const outlineToggle = style({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  width: 24,
  height: 32,
  padding: 0,
  border: 0,
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  selectors: {
    '&:focus-visible': { outline: '2px solid currentcolor', outlineOffset: -2 },
    '&:disabled': { visibility: 'hidden' },
  },
});
globalStyle(`${outlineToggle} svg`, { transition: 'rotate 150ms ease-out' });
globalStyle(`${outlineToggle}[aria-expanded="true"] svg`, { rotate: '90deg' });
/* Aparecem na linha sob o ponteiro ou com foco; ligados, ficam à vista. */
export const outlineFlag = style([
  outlineToggle,
  {
    opacity: 0,
    selectors: {
      [`${outlineRow}:hover &, ${outlineRow}:focus-within &, &[aria-pressed="true"]`]: {
        opacity: 1,
      },
    },
    '@media': { '(hover: none)': { opacity: 1 } },
  },
]);
export const outlineName = style({
  flex: 1,
  minWidth: 0,
  height: 24,
  marginRight: tokens.space[1],
  padding: `0 ${tokens.space[1]}`,
  border: `1px solid ${tokens.color.ring}`,
  background: tokens.color.surface,
  color: tokens.color.text,
  font: 'inherit',
  outline: 'none',
});
export const outlineItem = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  flex: 1,
  width: '100%',
  minWidth: 0,
  minHeight: 32,
  textAlign: 'left',
  border: 0,
  background: 'transparent',
  padding: 0,
  font: 'inherit',
  fontSize: '0.8125rem',
  cursor: 'pointer',
  color: 'inherit',
  selectors: {
    '&:focus-visible': { outline: '2px solid currentcolor', outlineOffset: -2 },
    '&[data-hidden="true"]': { opacity: 0.55 },
  },
});
globalStyle(`${outlineItem} svg`, { flexShrink: 0 });
export const outlineLabel = style({
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
export const outlineText = style({ opacity: 0.7 });

/* ------------------------------------------------------------------ busca e atalhos */
export const found = style({ maxHeight: 'min(420px, 55dvh)', overflow: 'auto' });
export const foundGroup = style({
  padding: `${tokens.space[3]} ${tokens.space[2]} ${tokens.space[1]}`,
  fontSize: '0.75rem',
  fontWeight: 500,
  color: tokens.color.muted,
});
export const foundItem = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  minHeight: 36,
  padding: `0 ${tokens.space[2]}`,
  fontSize: '0.8125rem',
  cursor: 'pointer',
  selectors: { '&[aria-selected="true"]': { background: tokens.color.accent } },
});
export const keys = style({
  marginLeft: 'auto',
  font: 'inherit',
  fontSize: '0.75rem',
  color: tokens.color.muted,
  whiteSpace: 'nowrap',
});
export const shortcuts = style({
  columns: '2 300px',
  columnGap: tokens.space[6],
});
globalStyle(`${shortcuts} > section`, {
  breakInside: 'avoid',
  marginBottom: tokens.space[5],
});
export const shortcutList = style({ margin: 0 });
globalStyle(`${shortcutList} > div`, {
  display: 'flex',
  alignItems: 'baseline',
  gap: tokens.space[3],
  padding: `${tokens.space[1]} 0`,
  fontSize: '0.8125rem',
});
globalStyle(`${shortcutList} dd`, { margin: '0 0 0 auto' });

/* ------------------------------------------------------------------ propriedades */
export const inspectorHead = style({
  position: 'sticky',
  top: `calc(-1 * ${tokens.space[4]})`,
  zIndex: 2,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: tokens.space[1],
  background: tokens.color.surface,
  margin: `calc(-1 * ${tokens.space[4]}) calc(-1 * ${tokens.space[4]}) 0`,
  padding: `${tokens.space[2]} ${tokens.space[2]} ${tokens.space[2]} ${tokens.space[4]}`,
  borderBottom: `1px solid ${tokens.color.border}`,
});
export const inspectorName = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  minWidth: 0,
  fontWeight: 500,
});
globalStyle(`${inspectorName} > svg`, { color: tokens.color.primary, flexShrink: 0 });
export const actions = style({ display: 'flex' });
export const section = style([
  stack,
  {
    selectors: {
      '& + &': {
        borderTop: `1px solid ${tokens.color.border}`,
        paddingTop: tokens.space[4],
      },
    },
  },
]);
/* Ações para vários blocos: uma por linha, com o ícone à esquerda. */
export const manyActions = style({ display: 'grid', gap: tokens.space[2] });
globalStyle(`${manyActions} > button`, { justifyContent: 'flex-start' });
export const pair = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: tokens.space[3],
  alignItems: 'end',
});
export const entry = style({
  borderBottom: `1px solid ${tokens.color.border}`,
  paddingBottom: tokens.space[3],
  fontSize: '0.8125rem',
  display: 'grid',
  gap: tokens.space[1],
  justifyItems: 'start',
});

export const sectionHead = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[2],
});
export const ruler = style({
  display: 'grid',
  gap: 2,
  height: 36,
  padding: 2,
  border: `1px solid ${tokens.color.input}`,
  background: tokens.color.surface,
  cursor: 'ew-resize',
  touchAction: 'none',
  userSelect: 'none',
});
globalStyle(`${ruler} > span`, { background: tokens.color.fog, pointerEvents: 'none' });
globalStyle(`${ruler} > span[data-on="true"]`, { background: tokens.color.primary });
globalStyle(`fieldset:disabled ${ruler}`, { cursor: 'default', opacity: 0.6 });

/* ------------------------------------------------------------------ tema do site */
export const presetGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: tokens.space[2],
});
export const preset = style({
  display: 'grid',
  gap: tokens.space[2],
  padding: tokens.space[2],
  border: `1px solid ${tokens.color.border}`,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
  color: tokens.color.text,
  font: 'inherit',
  fontSize: '0.75rem',
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover:not(:disabled)': {
      borderColor: tokens.color.primary,
      background: tokens.color.accent,
    },
    '&:focus-visible': focusRing,
    '&[aria-pressed="true"]': {
      borderColor: tokens.color.primary,
      boxShadow: `inset 0 0 0 1px ${tokens.color.primary}`,
    },
    '&:disabled': { opacity: 0.5, cursor: 'default' },
  },
});
export const swatches = style({
  display: 'flex',
  height: 24,
  width: '100%',
  minWidth: 96,
  border: `1px solid ${tokens.color.border}`,
});
globalStyle(`${swatches} > span`, { flex: 1 });
/* Miniatura do catálogo: usa só as variáveis do tema, em tamanho reduzido. */
export const miniature = style({
  fontFamily: 'var(--cms-font-body)',
  fontSize: '0.75rem',
  lineHeight: 1.5,
  background: 'var(--cms-color-background)',
  color: 'var(--cms-color-text)',
  border: `1px solid ${tokens.color.border}`,
  overflow: 'hidden',
});
export const miniatureHeader = style({
  display: 'flex',
  justifyContent: 'space-between',
  padding: `${tokens.space[2]} ${tokens.space[3]}`,
  background: 'var(--cms-color-surface)',
  borderBottom: '1px solid var(--cms-color-border)',
});
export const miniatureBody = style({
  display: 'grid',
  justifyItems: 'start',
  gap: 'calc(var(--cms-space-sm) * .75)',
  padding: `var(--cms-space-md) ${tokens.space[3]}`,
  minHeight: 148,
  alignContent: 'center',
});
export const miniatureTitle = style({
  fontFamily: 'var(--cms-font-heading)',
  fontWeight: 'var(--cms-font-heading-weight)',
  fontSize: '1.25rem',
  lineHeight: 1.2,
});
export const miniatureLink = style({
  color: 'var(--cms-color-primary)',
  textDecoration: 'underline',
});
export const miniatureMuted = style({ color: 'var(--cms-color-muted)' });
export const miniatureButton = style({
  background: 'var(--cms-color-primary)',
  color: 'var(--cms-color-on-primary)',
  borderRadius: 'var(--cms-radius)',
  padding: '5px 12px',
  fontWeight: 500,
});
export const colorRow = style({
  display: 'grid',
  gridTemplateColumns: '2.25rem minmax(0, 1fr)',
  gap: tokens.space[2],
});
export const colorPicker = style({
  width: '2.25rem',
  height: '2.25rem',
  padding: 2,
  border: `1px solid ${tokens.color.input}`,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
  cursor: 'pointer',
  selectors: { '&:focus-visible': focusRing, '&:disabled': { cursor: 'default' } },
});
/* Iguais a header e footer em apps/site/src/styles/blocks.css.ts. */
export const siteHeader = style({
  background: 'var(--cms-color-surface)',
  borderBottom: '1px solid var(--cms-color-border)',
});
export const siteFooter = style({
  borderTop: '1px solid var(--cms-color-border)',
  color: 'var(--cms-color-muted)',
  marginTop: 'var(--cms-space-xl)',
  fontSize: 'var(--cms-font-sm)',
});
export const siteRegion = style({ position: 'relative' });
/* Cobre a região inteira; o rótulo segue o dos blocos. */
export const regionEdit = style({
  position: 'absolute',
  inset: 0,
  zIndex: 2,
  width: '100%',
  padding: 0,
  border: 0,
  background: 'transparent',
  cursor: 'pointer',
  outline: `${scaledPx(1)} dashed transparent`,
  outlineOffset: scaledPx(-1),
  selectors: {
    '&:hover': { outlineColor: tokens.color.primary },
    '&:focus-visible': {
      outline: `${scaledPx(2)} solid ${tokens.color.primary}`,
      outlineOffset: scaledPx(-2),
    },
    '[data-block-drag] &': { pointerEvents: 'none' },
  },
});
globalStyle(`${regionEdit} > span`, {
  position: 'absolute',
  top: 0,
  left: 0,
  padding: `${scaledPx(3)} ${scaledPx(8)}`,
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
  fontFamily: tokens.font,
  fontSize: scaledPx(12),
  fontWeight: 500,
  lineHeight: 1.4,
});
/* Sem mouse não há como passar por cima: o rótulo fica sempre à vista. */
globalStyle(`${regionEdit}:not(:hover, :focus-visible) > span`, {
  '@media': { '(hover: hover)': { opacity: 0 } },
});
export const warning = style({
  padding: `${tokens.space[1]} ${tokens.space[2]}`,
  fontSize: '0.75rem',
  lineHeight: '1rem',
  background: statusColors.warn.background,
  border: `1px solid ${statusColors.warn.border}`,
  color: statusColors.warn.text,
});
export const previewPicker = style({ width: 'min(240px, 100%)' });
