import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { darkRegion, focusRing, shadow, statusColors, tokens } from './theme.css';

const NARROW = '(max-width: 900px)';
const hairline = `0 0 0 1px ${tokens.color.border}`;

/* ------------------------------------------------------------------ estrutura */
export const shell = style({ display: 'grid', gridTemplateColumns: '248px minmax(0, 1fr)', minHeight: '100vh', '@media': { [NARROW]: { gridTemplateColumns: 'minmax(0, 1fr)' } } });
export const side = style([darkRegion, {
  background: tokens.color.background, color: tokens.color.text, display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto',
  '@media': { [NARROW]: { position: 'fixed', zIndex: 40, width: 264, left: 0, visibility: 'hidden', transform: 'translateX(-100%)', transition: 'transform .15s cubic-bezier(.4,0,.2,1), visibility .15s', selectors: { '&[data-open="true"]': { transform: 'none', visibility: 'visible' } } } },
}]);
export const scrim = style({ display: 'none', '@media': { [NARROW]: { display: 'block', position: 'fixed', inset: 0, zIndex: 39, background: 'rgba(13,31,26,.7)', border: 0, padding: 0 } } });
export const menuBar = style([darkRegion, { background: tokens.color.background, color: tokens.color.text, display: 'none', '@media': { [NARROW]: { display: 'flex', alignItems: 'center', gap: tokens.space[3], padding: `${tokens.space[2]} ${tokens.space[4]}` } } }]);
export const brand = style({ display: 'flex', alignItems: 'center', gap: tokens.space[3], padding: `0 ${tokens.space[4]}`, minHeight: 56, fontSize: '1rem', borderBottom: `1px solid ${tokens.color.border}` });
globalStyle(`${brand} b, ${menuBar} b`, { color: tokens.color.primary });
export const nav = style({ display: 'grid', padding: `${tokens.space[2]} ${tokens.space[3]} ${tokens.space[4]}`, alignContent: 'start', flex: 1 });
export const navGroup = style({ fontSize: '0.75rem', color: tokens.color.muted, padding: `${tokens.space[4]} ${tokens.space[3]} ${tokens.space[1]}` });
export const navLink = style({
  color: tokens.color.muted, textDecoration: 'none', padding: `0 ${tokens.space[3]}`, height: '2.25rem', display: 'flex', alignItems: 'center', gap: tokens.space[3], border: '1px solid transparent',
  selectors: {
    '&:hover': { background: tokens.color.fog, color: tokens.color.text }, '&:focus-visible': focusRing,
    '&[data-status="active"]': { background: tokens.color.fog, color: tokens.color.primary, fontWeight: 500 },
  },
});
export const sideFoot = style({ padding: tokens.space[4], borderTop: `1px solid ${tokens.color.border}` });
export const content = style({ minWidth: 0, background: tokens.color.fog, display: 'flex', flexDirection: 'column' });
export const main = style({ padding: tokens.space[6], display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: tokens.space[5], alignContent: 'start', maxWidth: 1200, width: '100%', '@media': { [NARROW]: { padding: tokens.space[4] } } });
export const banner = style({ background: statusColors.warn.background, color: statusColors.warn.text, padding: `${tokens.space[2]} ${tokens.space[6]}`, fontSize: '0.75rem', lineHeight: '1rem', borderBottom: `1px solid ${statusColors.warn.border}`, '@media': { [NARROW]: { paddingInline: tokens.space[4] } } });
export const pageHead = style({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space[4], flexWrap: 'wrap', minHeight: '2.25rem' });
globalStyle(`${pageHead} h1`, { color: tokens.color.primary });
/* Links de texto; os que parecem botão têm classe própria e vencem esta regra. */
globalStyle(`:where(${main}) a`, { color: tokens.color.primary });
export const card = style({ background: tokens.color.surface, boxShadow: hairline, borderRadius: tokens.radius, padding: tokens.space[5], display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: tokens.space[4], alignContent: 'start' });
export const grid = style({ display: 'grid', gap: tokens.space[4], gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))' });
export const row = style({ display: 'flex', gap: tokens.space[2], alignItems: 'center', flexWrap: 'wrap' });
export const stat = style({ fontSize: '1.75rem', lineHeight: 1.2, fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: tokens.color.primary });
export const rowEnd = style([row, { alignItems: 'flex-end' }]);
export const muted = style({ color: tokens.color.muted });
export const mono = style({ fontSize: '0.75rem', margin: 0, overflowX: 'auto' });

/* ------------------------------------------------------------------ dados e formulários */
export const tableBox = style({ boxShadow: hairline, background: tokens.color.surface, minWidth: 0 });
globalStyle(`${tableBox} thead`, { background: tokens.color.accent });
globalStyle(`${tableBox} thead th`, { color: tokens.color.onAccent });
export const field = style({ display: 'grid', gap: 6, alignContent: 'start', minWidth: 0 });
export const label = style({ fontWeight: 500, lineHeight: 1.25 });
export const help = style({ fontSize: '0.75rem', lineHeight: '1rem', color: tokens.color.muted, margin: 0 });
/* Campo ativo é branco; o fundo tingido fica para o desativado. */
const controls = ['input', 'textarea', 'select-trigger'].map((slot) => `[data-slot="${slot}"]`);
globalStyle(controls.join(', '), { backgroundColor: tokens.color.surface });
globalStyle(controls.map((control) => `${control}:disabled`).join(', '), { backgroundColor: tokens.color.fog });
export const checkbox = style({ display: 'flex', alignItems: 'center', gap: tokens.space[2], cursor: 'pointer' });
globalStyle(`${checkbox} [data-slot="checkbox"]`, { borderRadius: 0 });
globalStyle(`${checkbox} svg`, { width: 12, height: 12 });

const notice = style({ padding: `${tokens.space[3]} ${tokens.space[4]}`, border: `1px solid ${tokens.color.border}`, borderRadius: tokens.radius, background: tokens.color.surface });
export const alert = styleVariants({
  error: [notice, { background: statusColors.danger.background, borderColor: statusColors.danger.border, color: statusColors.danger.text }],
  ok: [notice, { background: statusColors.info.background, borderColor: tokens.color.primary, color: statusColors.info.text }],
  info: [notice, { background: statusColors.info.background, borderColor: statusColors.info.border }],
});
/* Etiquetas: <Badge tone> marca o tom em data-tone, porque a classe da biblioteca não aceita outra junto. */
for (const [tone, { background, border, text }] of Object.entries(statusColors)) globalStyle(`span[data-tone="${tone}"]`, { background, borderColor: border, color: text });

/* Ajustes sobre o @openlab-ui/react 0.0.4: ghost sem o fundo nativo do <button> e links com aparência de botão sem sublinhado. */
export const buttonLink = style({ textDecoration: 'none' });
/* Ação secundária: contorno e texto na cor de ação. */
const outlined = { background: 'transparent', color: tokens.color.primary, borderColor: tokens.color.primary } as const;
export const buttonLinkSecondary = style({ ...outlined, selectors: { '&:hover': { background: tokens.color.accent, color: tokens.color.onAccent } } });
globalStyle('[data-variant="secondary"]', outlined);
globalStyle('[data-variant="secondary"]:hover', { background: tokens.color.accent, color: tokens.color.onAccent });
export const buttonLinkGhost = style({ borderColor: 'transparent', selectors: { '&:hover': { borderColor: tokens.color.primary } } });
globalStyle('[data-variant="ghost"]', { background: 'transparent', borderColor: 'transparent', color: 'inherit' });
globalStyle('[data-variant="ghost"]:hover', { borderColor: tokens.color.primary });
export const selectPopup = style({ backgroundColor: tokens.color.surface, boxShadow: `0 0 0 1px ${tokens.color.border}, ${shadow}` });
globalStyle(`${selectPopup} [data-highlighted]`, { backgroundColor: tokens.color.accent, color: tokens.color.onAccent });

/* ------------------------------------------------------------------ abas, opções e menus */
export const tabs = style({ display: 'block' });
export const tabList = style({ display: 'flex', width: '100%', height: 40, boxSizing: 'border-box', padding: `0 ${tokens.space[2]}`, borderBottom: `1px solid ${tokens.color.border}` });
export const tab = style({
  position: 'relative', flex: '1 1 auto', border: 0, background: 'transparent', padding: '0 4px', font: 'inherit', fontSize: '0.8125rem', color: tokens.color.muted, cursor: 'pointer', whiteSpace: 'nowrap',
  selectors: {
    '&:hover': { color: tokens.color.text }, '&:focus-visible': focusRing,
    '&[data-active]': { color: tokens.color.primary, fontWeight: 500 },
  },
});
export const segment = style({ color: tokens.color.muted, cursor: 'pointer' });
/* O sublinhado da aba ativa vem da biblioteca; aqui só encosta na borda da lista. */
globalStyle(`${tabList} ${tab}::after`, { bottom: -1, backgroundColor: tokens.color.primary });
globalStyle(`${segment}[aria-pressed="true"]`, { background: tokens.color.primary, color: tokens.color.onPrimary });
export const menuPopup = style({
  background: tokens.color.surface, border: `1px solid ${tokens.color.border}`, borderRadius: tokens.radius, padding: tokens.space[1], minWidth: 200, boxShadow: shadow, outline: 'none',
});
export const menuItem = style({
  display: 'flex', alignItems: 'center', gap: tokens.space[2], minHeight: 32, padding: `0 ${tokens.space[3]}`, color: tokens.color.text, textDecoration: 'none', cursor: 'pointer', outline: 'none',
  selectors: {
    '&[data-highlighted]': { background: tokens.color.accent }, '&[data-checked]': { fontWeight: 500, background: tokens.color.accent, color: tokens.color.onAccent }, '&[data-danger]': { color: tokens.color.danger },
    '&[data-disabled]': { opacity: 0.5, cursor: 'default' },
  },
});
