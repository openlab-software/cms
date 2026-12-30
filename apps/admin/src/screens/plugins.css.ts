import { globalStyle, style } from '@vanilla-extract/css';
import { alpha } from '@/ui/alpha';
import { focusRing, tokens } from '@/ui/theme.css';
import { bandPadding } from '@/ui/ui.css';

/**
 * Lista e painel dos plugins. A cor de cada um chega por --plug e --plug-ink, do
 * manifesto; aqui fica só onde ela pode aparecer.
 */
const NARROW = '(max-width: 760px)';
const divider = `1px solid ${tokens.color.border}`;
const plate = { background: 'var(--plug)', color: 'var(--plug-ink)' } as const;

export const logo = style({ display: 'block', flexShrink: 0 });

/* ------------------------------------------------------------------ lista */
export const finder = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(200px, 1fr) minmax(180px, 240px)',
  gap: tokens.space[4],
  alignItems: 'end',
  '@media': { [NARROW]: { gridTemplateColumns: 'minmax(0, 1fr)' } },
});
export const group = style({ display: 'grid', gap: tokens.space[4] });
export const groupHead = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  marginTop: tokens.space[3],
});
globalStyle(`${groupHead} h2`, { fontSize: '1.125rem' });
export const covers = style({
  display: 'grid',
  gap: tokens.space[4],
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))',
  listStyle: 'none',
  padding: 0,
});
export const cover = style({
  position: 'relative',
  display: 'grid',
  gridTemplateRows: 'auto 1fr',
  background: tokens.color.surface,
  boxShadow: `0 0 0 1px ${tokens.color.border}`,
  selectors: { '&:hover': { boxShadow: '0 0 0 2px var(--plug)' } },
});
export const coverPlate = style({
  ...plate,
  display: 'flex',
  alignItems: 'end',
  justifyContent: 'space-between',
  height: 132,
  padding: tokens.space[4],
  boxSizing: 'border-box',
});
export const coverBody = style({
  display: 'grid',
  alignContent: 'start',
  gap: tokens.space[2],
  padding: tokens.space[4],
});
globalStyle(`${coverBody} h3, ${cover} h3`, { fontSize: '1.0625rem' });
globalStyle(`${coverBody} p`, { color: tokens.color.muted });
export const coverLink = style({
  color: tokens.color.text,
  textDecoration: 'none',
  outline: 'none',
  selectors: { '&::after': { content: '""', position: 'absolute', inset: 0 } },
});
globalStyle(`:where(main) a.${coverLink}`, { color: tokens.color.text });
globalStyle(`li:has(> ${cover} .${coverLink}:focus-visible) > ${cover}`, focusRing);
globalStyle(`li:has(> ${cover})`, { display: 'grid' });
export const pinSpot = style({ position: 'relative', zIndex: 1 });
export const pin = style({
  display: 'grid',
  placeItems: 'center',
  width: 36,
  height: 36,
  padding: 0,
  border: '1px solid transparent',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  selectors: {
    '&:hover, &:focus-visible': { borderColor: 'currentColor', outline: 'none' },
    '&[aria-pressed="true"]': {
      background: 'var(--plug-ink)',
      color: 'var(--plug)',
    },
  },
});
export const offers = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(440px, 100%), 1fr))',
  gap: `0 ${tokens.space[6]}`,
  listStyle: 'none',
  padding: 0,
});
export const offerRow = style({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: '64px minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: tokens.space[4],
  padding: `${tokens.space[3]} 0`,
  borderBottom: divider,
});
globalStyle(`${offerRow}:has(.${coverLink}:focus-visible)`, focusRing);
export const offerPlate = style({
  ...plate,
  display: 'grid',
  placeItems: 'center',
  width: 64,
  height: 64,
});
globalStyle(`${offerRow} p`, { color: tokens.color.muted, fontSize: '0.8125rem' });
globalStyle(`${offerRow} h3`, { fontSize: '0.9375rem' });
export const offerAction = style({
  color: tokens.color.primary,
  textDecoration: 'underline',
});

/* ---------- painel de um plugin ---------- */
/**
 * Ocupa as três colunas do <main> e anula o respiro de cima: a faixa do plugin encosta no
 * menu e no topo.
 */
export const banner = style({
  ...plate,
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: tokens.space[5],
  gridColumn: '1 / -1',
  marginTop: `calc(-1 * ${tokens.space[6]})`,
  padding: `${tokens.space[5]} ${bandPadding}`,
  '@media': {
    [NARROW]: { gridTemplateColumns: 'auto minmax(0, 1fr)', gap: tokens.space[4] },
    '(max-width: 900px)': {
      marginTop: `calc(-1 * ${tokens.space[4]})`,
      padding: tokens.space[4],
    },
  },
});
globalStyle(`${banner} p`, { maxWidth: '62ch', marginTop: 4 });
export const bannerTools = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  // abaixo do texto, sem alargar a coluna do logo
  '@media': { [NARROW]: { gridColumn: '1 / -1' } },
});
globalStyle(`${bannerTools} a`, {
  color: 'inherit',
  padding: tokens.space[2],
});
globalStyle(`${bannerTools} a:focus-visible`, {
  outline: '2px solid currentColor',
});
export const sections = style({
  display: 'flex',
  gap: tokens.space[1],
  overflowX: 'auto',
  gridColumn: '1 / -1',
  marginTop: `calc(-1 * ${tokens.space[5]})`,
  // o texto da primeira aba, e não a borda dela, alinha com o conteúdo
  padding: `0 calc(${bandPadding} - ${tokens.space[3]})`,
  background: tokens.color.surface,
  borderBottom: divider,
  '@media': {
    '(max-width: 900px)': {
      padding: `0 calc(${tokens.space[4]} - ${tokens.space[3]})`,
    },
  },
});
export const sectionLink = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  minHeight: 48,
  padding: `0 ${tokens.space[3]}`,
  borderBottom: '3px solid transparent',
  textDecoration: 'none',
  selectors: {
    '&:hover': { background: tokens.color.fog },
    '&:focus-visible': { outline: `2px solid ${tokens.color.ring}`, outlineOffset: -2 },
    '&[data-status="active"]': { borderBottomColor: 'var(--plug)', fontWeight: 500 },
  },
});
globalStyle(`:where(main) a.${sectionLink}`, { color: tokens.color.text });

export const workHead = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'end',
  justifyContent: 'space-between',
  gap: tokens.space[4],
});
export const workSearch = style({ flex: '1 1 260px', maxWidth: 420 });
export const empty = style({
  display: 'grid',
  justifyItems: 'start',
  gap: tokens.space[3],
  padding: tokens.space[6],
  border: `1px dashed ${tokens.color.input}`,
});

/* ------------------------------------------------------------------ formulário */
export const form = style({
  display: 'grid',
  gap: tokens.space[5],
  alignItems: 'start',
  selectors: {
    '&[data-layout="desk"]': { gridTemplateColumns: 'minmax(0, 1fr) 320px' },
    '&[data-layout="split"]': {
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
    },
    '&[data-layout="stage"]': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  '@media': {
    '(max-width: 1100px)': {
      selectors: {
        '&[data-layout]': { gridTemplateColumns: 'minmax(0, 1fr)' },
      },
    },
  },
});
export const formMain = style({ display: 'grid', gap: tokens.space[5], minWidth: 0 });
export const formAside = style({
  display: 'grid',
  gap: tokens.space[5],
  minWidth: 0,
  '@media': {
    '(min-width: 1101px)': {
      selectors: {
        '[data-layout="desk"] > &, [data-layout="split"] > &': {
          position: 'sticky',
          top: tokens.space[5],
        },
      },
    },
  },
});
globalStyle(`[data-layout="stage"] > ${formAside}`, { order: -1 });
export const formSection = style({
  display: 'grid',
  gap: tokens.space[4],
  padding: tokens.space[5],
  margin: 0,
  minWidth: 0,
  background: tokens.color.surface,
  border: divider,
});
globalStyle(`${formSection} > header p`, {
  color: tokens.color.muted,
  fontSize: '0.8125rem',
  marginTop: 2,
});
export const preview = style({ margin: 0, minWidth: 0 });
globalStyle(`${preview} > figcaption`, {
  marginBottom: tokens.space[2],
  color: tokens.color.muted,
  fontSize: '0.75rem',
});

/* ------------------------------------------------------------------ sobre */
export const about = style({
  display: 'grid',
  gap: tokens.space[5],
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))',
  alignItems: 'start',
});
export const places = style({ listStyle: 'none', padding: 0 });
globalStyle(`${places} > li`, {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  padding: `${tokens.space[2]} 0`,
});
globalStyle(`${places} > li + li`, { borderTop: divider });

/** Variáveis que os painéis dos plugins leem (packages/plugin-sdk/src/admin.css). */
export const panel = style({
  // as partes do painel são linhas do próprio <main>
  display: 'contents',
  vars: {
    '--plug-tint': alpha('var(--plug)', 14),
    '--adm-surface': tokens.color.surface,
    '--adm-fog': tokens.color.fog,
    '--adm-text': tokens.color.text,
    '--adm-muted': tokens.color.muted,
    '--adm-border': tokens.color.border,
    '--adm-primary': tokens.color.primary,
    '--adm-ring': tokens.color.ring,
  },
});
globalStyle(`:where(${panel}) > *`, { gridColumn: 2, minWidth: 0 });
