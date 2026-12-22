import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { alpha } from '../ui/alpha';
import { focusRing, t } from '../ui/theme.css';

export const layout = style({ display: 'grid', gridTemplateColumns: '248px minmax(0, 1fr) 320px', gridTemplateRows: 'auto minmax(0, 1fr)', height: 'calc(100vh - 33px)', background: t.c.fog,
  '@media': { '(max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'none', height: 'auto' } } });
export const topbar = style({
  gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: t.s[2], padding: `${t.s[2]} ${t.s[4]}`, background: t.c.surface,
  borderBottom: `1px solid ${t.c.border}`, flexWrap: 'wrap', minHeight: 52,
});
export const panel = style({ background: t.c.surface, overflow: 'auto', padding: t.s[3], display: 'grid', alignContent: 'start', gap: t.s[3] });
export const left = style([panel, { borderRight: `1px solid ${t.c.border}`, padding: t.s[3] }]);
export const right = style([panel, { borderLeft: `1px solid ${t.c.border}` }]);
export const stage = style({ overflow: 'auto', padding: t.s[5], minWidth: 0 });
export const stageInner = style({ display: 'grid', gap: 12, justifyItems: 'center', width: 'max-content', minWidth: '100%', margin: '0 auto' });
export const frame = style({
  background: 'var(--cms-color-surface)', boxShadow: `0 0 0 1px ${alpha(t.c.text, 10)}`, minHeight: 400,
  containerType: 'inline-size', containerName: 'cms', transition: 'width .2s ease', overflow: 'hidden',
});
export const frameWidth = styleVariants({ xs: { width: 390 }, md: { width: 820 }, lg: { width: 1240 } });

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

export const block = style({
  position: 'relative', outline: '1px dashed transparent', outlineOffset: -1, minHeight: 24, cursor: 'pointer',
  selectors: { '&:hover': { outlineColor: t.c.muted }, '&[data-selected="true"]': { outline: `2px solid ${t.c.primary}` }, '&[data-dragging="true"]': { opacity: 0.35 } },
});
export const blockLabel = style({
  position: 'absolute', top: -1, left: -1, zIndex: 3, display: 'none', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 500,
  background: t.c.primary, color: t.c.onPrimary, padding: '2px 6px', fontFamily: t.f, lineHeight: 1.4,
  selectors: { [`${block}:hover > &, ${block}[data-selected="true"] > &`]: { display: 'flex' } },
});
export const handle = style({ cursor: 'grab', border: 0, background: 'transparent', color: 'inherit', padding: 0, font: 'inherit', fontSize: 13, lineHeight: 1 });
export const dropZone = style({
  height: 6, margin: '-3px 0', position: 'relative', zIndex: 2, gridColumn: '1 / -1',
  selectors: { '&[data-active="true"]': { height: 12, margin: '0', background: alpha(t.c.primary, 12) }, '&[data-over="true"]': { background: t.c.primary } },
});
export const dropZoneOverlay = style({
  position: 'absolute', left: 0, right: 0, top: -6, height: 12, zIndex: 4, pointerEvents: 'none',
  selectors: { '&[data-active="true"]': { pointerEvents: 'auto' }, '&[data-over="true"]': { background: t.c.primary, height: 6, top: -3 } },
});
globalStyle(`${frame} .plugin-html h2`, { margin: '0 0 8px', fontSize: 'var(--cms-font-xl)' });
globalStyle(`${frame} .plugin-html ul`, { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 });
globalStyle(`${frame} .plugin-html li`, { padding: '8px 16px', border: '1px solid var(--cms-color-border)', });
globalStyle(`${frame} .plugin-html time`, { color: 'var(--cms-color-muted)', fontSize: '0.875rem', marginRight: 8 });
export const emptyContainer = style({
  border: `1px dashed ${t.c.border}`, padding: t.s[3], color: t.c.muted, fontSize: 13, textAlign: 'center', fontFamily: t.f,
});
export const paletteItem = style({
  display: 'flex', alignItems: 'center', gap: t.s[2], padding: `${t.s[2]} ${t.s[3]}`, border: `1px solid ${t.c.border}`, borderRadius: t.r,
  background: t.c.surface, cursor: 'grab', fontSize: 13, userSelect: 'none', selectors: { '&:hover': { borderColor: t.c.text }, '&:focus-visible': focusRing },
});
export const sectionTitle = style({ fontSize: '0.75rem', color: t.c.muted, margin: `${t.s[2]} 0 0` });
export const outlineItem = style({
  display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'transparent', padding: '4px 6px', font: 'inherit', fontSize: 13,
  cursor: 'pointer', color: t.c.text, selectors: { '&:hover': { background: t.c.fog }, '&[data-selected="true"]': { background: t.c.text, color: t.c.bg } },
});
export const tabs = style({ display: 'flex', gap: 4, borderBottom: `1px solid ${t.c.border}`, paddingBottom: 4 });
export const tab = style({
  border: 0, background: 'transparent', padding: '6px 10px', font: 'inherit', fontSize: 13, color: t.c.muted, cursor: 'pointer',
  selectors: { '&[data-active="true"]': { background: t.c.text, color: t.c.bg } },
});
export const status = style({ fontSize: 12, color: t.c.muted, marginLeft: 'auto' });
export const segmented = style({ display: 'inline-flex', border: `1px solid ${t.c.border}`, borderRadius: t.r, overflow: 'hidden' });
export const segment = style({
  border: 0, background: t.c.surface, padding: '6px 10px', font: 'inherit', fontSize: 13, cursor: 'pointer', color: t.c.muted,
  selectors: { '&[data-active="true"]': { background: t.c.text, color: t.c.bg }, '& + &': { borderLeft: `1px solid ${t.c.border}` } },
});
export const entry = style({ borderLeft: `1px solid ${t.c.border}`, paddingLeft: t.s[2], fontSize: 13 });
