import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { alpha } from '../ui/alpha';
import { focusRing, t } from '../ui/theme.css';

/** Abaixo desta largura os painéis viram gavetas sobre o canvas (mesmo valor em Editor.tsx). */
const NARROW = '(max-width: 1100px)';
const COMPACT = '(max-width: 760px)';

/* ------------------------------------------------------------------ estrutura: barra no topo, blocos | canvas | propriedades */
export const layout = style({
  display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gridTemplateRows: 'auto auto minmax(0, 1fr)', height: '100dvh', overflow: 'hidden', position: 'relative', background: t.c.fog,
});
export const topbar = style({
  gridColumn: '1 / -1', gridRow: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'center', columnGap: t.s[4], minHeight: 52, padding: `0 ${t.s[3]}`,
  background: t.c.surface, borderBottom: `1px solid ${t.c.border}`,
  '@media': { [COMPACT]: { gridTemplateColumns: 'minmax(0, 1fr) auto', rowGap: t.s[2], padding: t.s[2] } },
});
const zone = style({ display: 'flex', alignItems: 'center', gap: t.s[2], minWidth: 0 });
export const zoneStart = style([zone]);
export const zoneCenter = style([zone, { justifyContent: 'center', '@media': { [COMPACT]: { gridColumn: '1 / -1', gridRow: 2, justifyContent: 'space-between' } } }]);
export const zoneEnd = style([zone, { justifyContent: 'flex-end' }]);
export const divider = style({ width: 1, height: 20, background: t.c.border, flexShrink: 0 });
export const docTitle = style({ display: 'grid', minWidth: 0, lineHeight: 1.3 });
globalStyle(`${docTitle} > *`, { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
globalStyle(`${docTitle} h1`, { fontSize: '0.875rem', lineHeight: 1.3 });
export const docMeta = style({ fontSize: '0.75rem', color: t.c.muted });
export const zoomValue = style({ minWidth: '4ch', textAlign: 'right', fontVariantNumeric: 'tabular-nums' });
export const status = style({ fontSize: '0.75rem', color: t.c.muted, whiteSpace: 'nowrap', selectors: { '&[data-error="true"]': { color: t.c.danger } }, '@media': { '(max-width: 1240px)': { selectors: { '&:not([data-error="true"])': { display: 'none' } } } } });

export const messages = style({ gridColumn: '1 / -1', gridRow: 2, display: 'grid', minWidth: 0 });
export const message = style({
  display: 'flex', alignItems: 'center', gap: t.s[3], minHeight: 40, padding: `${t.s[1]} ${t.s[4]}`, fontSize: '0.8125rem', background: t.c.surface, borderBottom: `1px solid ${t.c.border}`,
  selectors: { '&[data-tone="error"]': { color: t.c.danger } },
});
export const messageText = style({ flex: 1, minWidth: 0, overflowWrap: 'anywhere' });

const side = style({
  gridRow: 3, display: 'flex', flexDirection: 'column', minHeight: 0, background: t.c.surface,
  selectors: { '&[hidden]': { display: 'none' } },
  '@media': { [NARROW]: { zIndex: 20, maxWidth: 'calc(100vw - 48px)', boxShadow: '0 8px 24px rgba(0,0,0,.12)' } },
});
export const left = style([side, { gridColumn: 1, width: 264, borderRight: `1px solid ${t.c.border}`, '@media': { [NARROW]: { gridColumn: '1 / -1', justifySelf: 'start' } } }]);
export const right = style([side, { gridColumn: 3, width: 320, borderLeft: `1px solid ${t.c.border}`, '@media': { [NARROW]: { gridColumn: '1 / -1', justifySelf: 'end' } } }]);
export const panelBody = style({ flex: 1, minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain', padding: t.s[4] });
export const stack = style({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: t.s[4], alignContent: 'start' });
export const plainFieldset = style({ border: 0, padding: 0, margin: 0, minWidth: 0 });

/* ------------------------------------------------------------------ canvas */
export const stage = style({ gridColumn: 2, gridRow: 3, overflow: 'auto', padding: t.s[5], minWidth: 0, scrollbarGutter: 'stable', '@media': { [NARROW]: { gridColumn: '1 / -1' } } });
export const scaled = style({ margin: '0 auto', position: 'relative' });
export const page = style({ transformOrigin: '0 0' });
export const frame = style({
  background: 'var(--cms-color-surface)', boxShadow: `0 0 0 1px ${alpha(t.c.text, 10)}`, minHeight: 640,
  containerType: 'inline-size', containerName: 'cms', overflowX: 'clip', // na vertical fica visível: o rótulo do primeiro bloco sai acima da moldura
});

/* Variáveis do tema do site dentro do canvas (os blocos de plugins usam --cms-*). Manter igual a apps/site/src/styles/theme.css.ts. */
globalStyle(`${frame}`, {
  vars: {
    '--cms-color-text': 'oklch(0.145 0 0)', '--cms-color-muted': 'oklch(0.556 0 0)', '--cms-color-primary': 'oklch(0.205 0 0)', '--cms-color-on-primary': 'oklch(0.985 0 0)',
    '--cms-color-surface': 'oklch(1 0 0)', '--cms-color-border': 'oklch(0.922 0 0)', '--cms-font-sm': '0.875rem', '--cms-font-lg': '1.125rem', '--cms-font-xl': '1.5rem',
    '--cms-font-xxl': '2.25rem', '--cms-space-sm': '8px', '--cms-space-md': '16px', '--cms-space-lg': '32px', '--cms-radius': '0', '--cms-gap': '16px',
  },
  fontFamily: t.f, color: 'var(--cms-color-text)', lineHeight: 1.55, fontSize: 16,
});
globalStyle(`${frame} img`, { maxWidth: '100%', height: 'auto' });

/* `--inv` (definido em Stage.tsx) compensa a redução do canvas: contornos e rótulos ficam do mesmo tamanho em qualquer zoom. */
const px = (n: number) => `calc(${n}px * var(--inv, 1))`;
export const block = style({
  position: 'relative', outline: `${px(1)} dashed transparent`, outlineOffset: px(-1), minHeight: 24, cursor: 'pointer',
  selectors: { '&:hover': { outlineColor: t.c.muted }, '&[data-selected="true"]': { outline: `${px(2)} solid ${t.c.primary}`, outlineOffset: px(-2) }, '&[data-dragging="true"]': { opacity: 0.35 } },
});
export const blockLabel = style({
  position: 'absolute', bottom: '100%', left: 0, zIndex: 3, display: 'none', alignItems: 'center', gap: px(4), fontSize: px(12), fontWeight: 500,
  background: t.c.primary, color: t.c.onPrimary, padding: `${px(3)} ${px(8)}`, fontFamily: t.f, lineHeight: 1.4, whiteSpace: 'nowrap',
  selectors: { [`${block}:hover:not(:has(${block}:hover)) > &, ${block}[data-selected="true"] > &`]: { display: 'flex' } },
});
export const handle = style({ display: 'flex', cursor: 'grab', border: 0, background: 'transparent', color: 'inherit', padding: 0, marginLeft: px(-4), selectors: { '&:focus-visible': { outline: `${px(2)} solid ${t.c.onPrimary}` } } });
globalStyle(`${handle} svg`, { width: px(14), height: px(14) });
export const dropZone = style({
  height: px(6), margin: `${px(-3)} 0`, position: 'relative', zIndex: 2, gridColumn: '1 / -1',
  selectors: { '&[data-active="true"]': { height: px(12), margin: '0', background: alpha(t.c.primary, 12) }, '&[data-over="true"]': { background: t.c.primary } },
});
export const dropZoneOverlay = style({
  position: 'absolute', left: 0, right: 0, top: px(-6), height: px(12), zIndex: 4, pointerEvents: 'none',
  selectors: { '&[data-active="true"]': { pointerEvents: 'auto' }, '&[data-over="true"]': { background: t.c.primary, height: px(6), top: px(-3) } },
});
globalStyle(`${frame} .plugin-html h2`, { margin: '0 0 8px', fontSize: 'var(--cms-font-xl)' });
globalStyle(`${frame} .plugin-html ul`, { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 });
globalStyle(`${frame} .plugin-html li`, { padding: '8px 16px', border: '1px solid var(--cms-color-border)', });
globalStyle(`${frame} .plugin-html time`, { color: 'var(--cms-color-muted)', fontSize: '0.875rem', marginRight: 8 });
export const emptyContainer = style({
  border: `${px(1)} dashed ${t.c.border}`, padding: px(12), color: t.c.muted, fontSize: px(13), textAlign: 'center', fontFamily: t.f,
});
globalStyle(`[data-cms-root][data-empty] > ${emptyContainer}`, { padding: `${px(72)} ${px(24)}`, margin: px(24) });

/* ------------------------------------------------------------------ blocos e estrutura */
export const search = style({ position: 'relative' });
globalStyle(`${search} svg`, { position: 'absolute', left: 10, top: 10, color: t.c.muted, pointerEvents: 'none' });
globalStyle(`${search} input`, { paddingLeft: 34 });
export const paletteGrid = style({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: t.s[2] });
export const paletteItem = style({
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: t.s[2], minHeight: 80, padding: t.s[2], border: `1px solid ${t.c.border}`, borderRadius: t.r,
  background: t.c.surface, color: t.c.text, cursor: 'grab', font: 'inherit', fontSize: '0.75rem', lineHeight: 1.25, textAlign: 'center', overflowWrap: 'anywhere', userSelect: 'none',
  selectors: { '&:hover': { borderColor: t.c.text }, '&:active': { cursor: 'grabbing' }, '&:focus-visible': focusRing },
});
// O arraste só começa se o alvo do ponteiro for o próprio botão.
globalStyle(`${paletteItem} > *`, { pointerEvents: 'none' });
export const group = style({ display: 'grid', gap: t.s[2] });
export const sectionTitle = style({ fontSize: '0.75rem', lineHeight: '1rem', fontWeight: 500, color: t.c.muted, margin: 0 });
export const outlineItem = style({
  display: 'flex', alignItems: 'center', gap: t.s[2], width: '100%', minHeight: 32, textAlign: 'left', border: '1px solid transparent', background: 'transparent', padding: `0 ${t.s[2]}`, font: 'inherit', fontSize: '0.8125rem',
  cursor: 'pointer', color: t.c.text, selectors: { '&:hover': { background: t.c.fog }, '&:focus-visible': focusRing, '&[data-selected="true"]': { background: t.c.text, color: t.c.bg }, '&[data-hidden="true"]': { opacity: 0.55 } },
});
globalStyle(`${outlineItem} svg`, { flexShrink: 0 });
export const outlineLabel = style({ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
export const outlineText = style({ opacity: 0.7 });

/* ------------------------------------------------------------------ propriedades */
export const inspectorHead = style({
  position: 'sticky', top: `calc(-1 * ${t.s[4]})`, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: t.s[1], background: t.c.surface,
  margin: `calc(-1 * ${t.s[4]}) calc(-1 * ${t.s[4]}) 0`, padding: `${t.s[2]} ${t.s[2]} ${t.s[2]} ${t.s[4]}`, borderBottom: `1px solid ${t.c.border}`,
});
export const inspectorName = style({ display: 'flex', alignItems: 'center', gap: t.s[2], minWidth: 0, fontWeight: 500 });
export const actions = style({ display: 'flex' });
export const section = style([stack, { selectors: { '& + &': { borderTop: `1px solid ${t.c.border}`, paddingTop: t.s[4] } } }]);
export const pair = style({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: t.s[3], alignItems: 'end' });
export const entry = style({ borderBottom: `1px solid ${t.c.border}`, paddingBottom: t.s[3], fontSize: '0.8125rem', display: 'grid', gap: t.s[1], justifyItems: 'start' });
