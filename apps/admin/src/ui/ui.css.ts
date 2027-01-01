import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { darkRegion, focusRing, shadow, statusColors, tokens } from './theme.css';

const NARROW = '(max-width: 900px)';
const hairline = `0 0 0 1px ${tokens.color.border}`;

/* ------------------------------------------------------------------ estrutura */
export const shell = style({
  display: 'grid',
  gridTemplateColumns: '248px minmax(0, 1fr)',
  minHeight: '100vh',
  '@media': { [NARROW]: { gridTemplateColumns: 'minmax(0, 1fr)' } },
});
export const side = style([
  darkRegion,
  {
    background: tokens.color.background,
    color: tokens.color.text,
    display: 'flex',
    flexDirection: 'column',
    position: 'sticky',
    top: 0,
    height: '100vh',
    overflowY: 'auto',
    '@media': {
      [NARROW]: {
        position: 'fixed',
        zIndex: 40,
        width: 264,
        left: 0,
        visibility: 'hidden',
        transform: 'translateX(-100%)',
        transition: 'transform .15s cubic-bezier(.4,0,.2,1), visibility .15s',
        selectors: {
          '&[data-open="true"]': { transform: 'none', visibility: 'visible' },
        },
      },
    },
  },
]);
export const scrim = style({
  display: 'none',
  '@media': {
    [NARROW]: {
      display: 'block',
      position: 'fixed',
      inset: 0,
      zIndex: 39,
      background: 'rgba(13,31,26,.7)',
      border: 0,
      padding: 0,
    },
  },
});
export const menuBar = style([
  darkRegion,
  {
    background: tokens.color.background,
    color: tokens.color.text,
    display: 'none',
    '@media': {
      [NARROW]: {
        display: 'flex',
        alignItems: 'center',
        gap: tokens.space[3],
        padding: `${tokens.space[2]} ${tokens.space[4]}`,
      },
    },
  },
]);
export const brand = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[3],
  padding: `0 ${tokens.space[4]}`,
  minHeight: 56,
  fontSize: '1rem',
  borderBottom: `1px solid ${tokens.color.border}`,
});
globalStyle(`${brand} b, ${menuBar} b`, { color: tokens.color.primary });
export const nav = style({
  display: 'grid',
  padding: `${tokens.space[2]} ${tokens.space[3]} ${tokens.space[4]}`,
  alignContent: 'start',
  flex: 1,
});
export const navGroup = style({
  fontSize: '0.75rem',
  color: tokens.color.muted,
  padding: `${tokens.space[4]} ${tokens.space[3]} ${tokens.space[1]}`,
});
export const navLink = style({
  color: tokens.color.muted,
  textDecoration: 'none',
  padding: `0 ${tokens.space[3]}`,
  height: '2.25rem',
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[3],
  border: '1px solid transparent',
  selectors: {
    '&:hover': { background: tokens.color.fog, color: tokens.color.text },
    '&:focus-visible': focusRing,
    '&[data-status="active"]': {
      background: tokens.color.fog,
      color: tokens.color.primary,
      fontWeight: 500,
    },
  },
});
/** Logo de um plugin fixado, no lugar do ícone. */
export const navLogo = style({
  display: 'grid',
  placeItems: 'center',
  width: 20,
  height: 20,
  margin: '0 -2px',
  background: 'var(--plug)',
});
export const sideFoot = style({
  padding: tokens.space[4],
  borderTop: `1px solid ${tokens.color.border}`,
});
export const content = style({
  minWidth: 0,
  background: tokens.color.fog,
  display: 'flex',
  flexDirection: 'column',
});
const CONTENT_WIDTH = '1136px';
const gutter = (minimum: string) => `minmax(${minimum}, 1fr)`;
const columns = (minimum: string) =>
  `${gutter(minimum)} minmax(0, ${CONTENT_WIDTH}) ${gutter(minimum)}`;
/** O conteúdo fica na coluna do meio; as laterais dividem o espaço que sobra. */
export const main = style({
  paddingBlock: tokens.space[6],
  display: 'grid',
  gridTemplateColumns: columns(tokens.space[6]),
  rowGap: tokens.space[5],
  alignContent: 'start',
  '@media': {
    [NARROW]: {
      paddingBlock: tokens.space[4],
      gridTemplateColumns: columns(tokens.space[4]),
    },
  },
});
globalStyle(`:where(${main}) > *`, { gridColumn: 2, minWidth: 0 });
/** Respiro lateral de uma faixa de ponta a ponta, para alinhar com o conteúdo. */
export const bandPadding = `max(${tokens.space[6]}, (100% - ${CONTENT_WIDTH}) / 2)`;
export const pageHead = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[4],
  flexWrap: 'wrap',
  minHeight: '2.25rem',
});
globalStyle(`${pageHead} h1`, { color: tokens.color.primary });
/* Links de texto; os que parecem botão têm classe própria e vencem esta regra. */
globalStyle(`:where(${main}) a`, { color: tokens.color.primary });
export const card = style({
  background: tokens.color.surface,
  boxShadow: hairline,
  borderRadius: tokens.radius,
  padding: tokens.space[5],
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: tokens.space[4],
  alignContent: 'start',
});
export const grid = style({
  display: 'grid',
  gap: tokens.space[4],
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))',
});
export const row = style({
  display: 'flex',
  gap: tokens.space[2],
  alignItems: 'center',
  flexWrap: 'wrap',
});
export const stat = style({
  fontSize: '1.75rem',
  lineHeight: 1.2,
  fontWeight: 500,
  fontVariantNumeric: 'tabular-nums',
  color: tokens.color.primary,
});
export const rowEnd = style([row, { alignItems: 'flex-end' }]);
export const muted = style({ color: tokens.color.muted });
export const mono = style({ fontSize: '0.75rem', margin: 0, overflowX: 'auto' });

/* ------------------------------------------------------------------ ficha de um item */
const divider = `1px solid ${tokens.color.border}`;
export const sheet = style({ gap: tokens.space[5] });
export const sheetHead = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: `${tokens.space[3]} ${tokens.space[5]}`,
});
export const sheetTitle = style({
  display: 'grid',
  gap: tokens.space[1],
  flex: '1 1 320px',
});
globalStyle(`${sheetTitle} h2`, { fontSize: '1.25rem' });
globalStyle(`${sheetTitle} p`, { color: tokens.color.muted, maxWidth: '70ch' });
export const sheetGroups = style({
  display: 'grid',
  gap: `${tokens.space[5]} 3rem`,
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
  borderTop: divider,
  paddingTop: tokens.space[5],
});
globalStyle(`${sheetGroups} h3`, {
  fontSize: '0.875rem',
  marginBottom: tokens.space[2],
  color: tokens.color.primary,
});
export const sheetFoot = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  borderTop: divider,
  paddingTop: tokens.space[3],
  // alinha o texto dos botões sem borda ao conteúdo
  margin: `0 -${tokens.space[2]} -${tokens.space[3]}`,
});
/** Pares de nome e valor, um por linha. */
export const facts = style({ margin: 0 });
globalStyle(`${facts} > div`, {
  display: 'flex',
  justifyContent: 'space-between',
  gap: tokens.space[4],
  padding: '6px 0',
});
globalStyle(`${facts} > div + div`, { borderTop: divider });
globalStyle(`${facts} dt`, { color: tokens.color.muted });
globalStyle(`${facts} dd`, {
  margin: 0,
  textAlign: 'right',
  overflowWrap: 'anywhere',
  fontVariantNumeric: 'tabular-nums',
});
/** Ação destrutiva que não deve chamar mais atenção que as outras. */
export const quietDanger = style({});
globalStyle(`${quietDanger} button`, { color: tokens.color.danger });

/*
 * ------------------------------------------------------------------ dados e formulários
 */
export const tableBox = style({
  boxShadow: hairline,
  background: tokens.color.surface,
  minWidth: 0,
});
globalStyle(`${tableBox} thead`, { background: tokens.color.accent });
globalStyle(`${tableBox} thead th`, { color: tokens.color.onAccent });
export const field = style({
  display: 'grid',
  gap: 6,
  alignContent: 'start',
  minWidth: 0,
});
export const label = style({ fontWeight: 500, lineHeight: 1.25 });
export const help = style({
  fontSize: '0.75rem',
  lineHeight: '1rem',
  color: tokens.color.muted,
  margin: 0,
});
/* Campo ativo é branco; o fundo tingido fica para o desativado. */
const controls = ['input', 'textarea', 'select-trigger'].map(
  (slot) => `[data-slot="${slot}"]`,
);
globalStyle(controls.join(', '), { backgroundColor: tokens.color.surface });
globalStyle(controls.map((control) => `${control}:disabled`).join(', '), {
  backgroundColor: tokens.color.fog,
});
export const labelRow = style({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: tokens.space[2],
  minWidth: 0,
});
export const value = style({
  fontSize: '0.75rem',
  color: tokens.color.muted,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  selectors: { '&[data-over]': { color: statusColors.warn.text, fontWeight: 500 } },
});
/* Endereço fixo colado ao campo: a moldura é uma só. */
export const prefixed = style({ display: 'flex', alignItems: 'stretch', minWidth: 0 });
globalStyle(`${prefixed} > span`, {
  display: 'flex',
  alignItems: 'center',
  padding: `0 ${tokens.space[2]}`,
  border: `1px solid ${tokens.color.input}`,
  borderRight: 0,
  background: tokens.color.fog,
  color: tokens.color.muted,
  fontSize: '0.8125rem',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: '55%',
});
globalStyle(`${prefixed} > input`, { flex: 1, minWidth: 0 });

/*
 * ------------------------------------------------------------------ campos de escolha
 * (fields.tsx)
 */
const control = {
  border: `1px solid ${tokens.color.input}`,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
  color: tokens.color.text,
  font: 'inherit',
} as const;
export const choices = style({
  display: 'flex',
  flexWrap: 'wrap',
  width: '100%',
  gap: 1,
  padding: 1,
  background: tokens.color.input,
  borderRadius: tokens.radius,
});
export const choice = style({
  flex: '1 1 auto',
  minHeight: 34,
  padding: `0 ${tokens.space[2]}`,
  border: 0,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
  color: tokens.color.text,
  font: 'inherit',
  fontSize: '0.8125rem',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  transition: 'background-color .15s, color .15s',
  selectors: {
    '&:hover:not(:disabled)': {
      background: tokens.color.accent,
      color: tokens.color.onAccent,
    },
    '&:focus-visible': { ...focusRing, position: 'relative', zIndex: 1 },
    '&[aria-pressed="true"], &[aria-pressed="true"]:hover:not(:disabled)': {
      background: tokens.color.primary,
      color: tokens.color.onPrimary,
    },
    '&:disabled': { cursor: 'default', opacity: 0.6 },
  },
});
/** Valores comuns de um campo, logo abaixo dele. */
export const suggestions = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: tokens.space[1],
});
export const suggestion = style({
  minHeight: 28,
  padding: `0 ${tokens.space[2]}`,
  border: `1px solid ${tokens.color.border}`,
  borderRadius: tokens.radius,
  background: 'transparent',
  color: tokens.color.muted,
  font: 'inherit',
  fontSize: '0.75rem',
  cursor: 'pointer',
  selectors: {
    '&:hover': { borderColor: tokens.color.primary, color: tokens.color.primary },
    '&:focus-visible': focusRing,
    '&[aria-pressed="true"]': {
      borderColor: tokens.color.primary,
      background: tokens.color.accent,
      color: tokens.color.onAccent,
      fontWeight: 500,
    },
  },
});
export const iconGrid = style([
  choices,
  {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
    maxHeight: 178,
    overflowY: 'auto',
  },
]);
globalStyle(`${iconGrid} > button`, { display: 'grid', placeItems: 'center' });
export const toggle = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[3],
  maxWidth: 480,
  minHeight: 28,
  fontWeight: 500,
  cursor: 'pointer',
});
export const stepper = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[1],
  maxWidth: 240,
});
globalStyle(`${stepper} > input`, {
  flex: 1,
  minWidth: 0,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
  appearance: 'textfield',
});
globalStyle(
  `${stepper} > input::-webkit-inner-spin-button, ${stepper} > ` +
    'input::-webkit-outer-spin-button',
  { appearance: 'none', margin: 0 },
);
export const stepperUnit = style({ color: tokens.color.muted, fontSize: '0.8125rem' });
export const slider = style({
  width: '100%',
  margin: 0,
  accentColor: tokens.color.primary,
  selectors: {
    '&:focus-visible': { outline: `2px solid ${tokens.color.ring}`, outlineOffset: 2 },
  },
});

export const pickerTrigger = style({
  ...control,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  width: '100%',
  minWidth: 0,
  minHeight: 36,
  padding: `6px ${tokens.space[3]}`,
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover:not(:disabled)': { borderColor: tokens.color.primary },
    '&:focus-visible': focusRing,
    '&[data-empty]': { color: tokens.color.muted },
    '&:disabled': { background: tokens.color.fog, cursor: 'default', opacity: 0.7 },
  },
});
globalStyle(`${pickerTrigger} > svg`, { flexShrink: 0, color: tokens.color.muted });
export const pickerText = style({
  display: 'grid',
  minWidth: 0,
  lineHeight: 1.35,
  overflowWrap: 'anywhere',
});
globalStyle(`${pickerText} > small`, { fontSize: '0.75rem', color: tokens.color.muted });
export const pickerPositioner = style({ zIndex: 60 });
export const pickerPopup = style({
  width: 'max(var(--anchor-width), 260px)',
  maxWidth: 'calc(100vw - 16px)',
  background: tokens.color.surface,
  color: tokens.color.text,
  border: `1px solid ${tokens.color.border}`,
  boxShadow: shadow,
  outline: 'none',
});
export const pickerSearch = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  padding: `0 ${tokens.space[3]}`,
  borderBottom: `1px solid ${tokens.color.border}`,
  color: tokens.color.muted,
});
globalStyle(`${pickerSearch} > input`, {
  flex: 1,
  minWidth: 0,
  height: 40,
  border: 0,
  outline: 'none',
  background: 'transparent',
  color: tokens.color.text,
  font: 'inherit',
});
globalStyle(`${pickerSearch} > input::placeholder`, {
  color: tokens.color.muted,
  opacity: 1,
});
export const pickerList = style({
  maxHeight: 'min(320px, calc(var(--available-height) - 48px))',
  overflowY: 'auto',
  outline: 'none',
  selectors: { '&:not(:empty)': { padding: tokens.space[1] } },
});
export const pickerItem = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  minHeight: 36,
  padding: `6px ${tokens.space[2]}`,
  cursor: 'pointer',
  outline: 'none',
  selectors: {
    '&[data-highlighted]': { background: tokens.color.accent },
    '&[data-selected]': { fontWeight: 500 },
  },
});
export const pickerEmpty = style({
  color: tokens.color.muted,
  fontSize: '0.8125rem',
  selectors: { '&:not(:empty)': { padding: tokens.space[3] } },
});

export const tags = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: tokens.space[1],
  listStyle: 'none',
  padding: 0,
});
export const tag = style({
  display: 'inline-flex',
  alignItems: 'center',
  maxWidth: '100%',
  background: tokens.color.accent,
  color: tokens.color.onAccent,
  border: `1px solid ${statusColors.info.border}`,
  fontSize: '0.8125rem',
  paddingLeft: tokens.space[2],
});
globalStyle(`${tag} > span`, {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle(`${tag} > button`, {
  display: 'grid',
  placeItems: 'center',
  width: 28,
  height: 28,
  border: 0,
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
});
globalStyle(`${tag} > button:hover`, {
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
});
globalStyle(`${tag} > button:focus-visible`, focusRing);

export const more = style({
  borderTop: `1px solid ${tokens.color.border}`,
  gridColumn: '1 / -1',
});
globalStyle(`${more} > summary`, {
  padding: `${tokens.space[3]} 0`,
  cursor: 'pointer',
  fontWeight: 500,
  color: tokens.color.primary,
});
globalStyle(`${more} > summary:focus-visible`, focusRing);
export const moreBody = style({
  display: 'grid',
  gap: tokens.space[4],
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, 100%), 1fr))',
  paddingBottom: tokens.space[2],
});

/*
 * ------------------------------------------------------------------ imagem, links e
 * galeria (pickers.tsx)
 */
export const linkList = style({
  display: 'grid',
  gap: tokens.space[1],
  listStyle: 'none',
  padding: 0,
});
export const linkItem = style({
  border: `1px solid ${tokens.color.border}`,
  minWidth: 0,
});
export const linkHead = style({
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  paddingRight: 2,
});
export const linkOpen = style({
  flex: 1,
  minWidth: 0,
  display: 'grid',
  border: 0,
  background: 'transparent',
  color: tokens.color.text,
  font: 'inherit',
  textAlign: 'left',
  padding: `6px ${tokens.space[2]}`,
  cursor: 'pointer',
  lineHeight: 1.35,
  selectors: { '&:hover': { color: tokens.color.primary }, '&:focus-visible': focusRing },
});
globalStyle(`${linkOpen} > *`, {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle(`${linkOpen} > small`, { fontSize: '0.75rem', color: tokens.color.muted });
export const linkBody = style({
  display: 'grid',
  gap: tokens.space[3],
  padding: tokens.space[3],
  borderTop: `1px solid ${tokens.color.border}`,
  background: tokens.color.fog,
});
export const textLink = style({ color: tokens.color.primary });
/* Escondido só para os olhos: o rótulo é o botão, e o foco do teclado aparece nele. */
export const fileInput = style({
  position: 'absolute',
  width: 1,
  height: 1,
  opacity: 0,
  overflow: 'hidden',
});
globalStyle(`label:has(> ${fileInput}:focus-visible)`, focusRing);
export const imagePreview = style({
  display: 'block',
  width: '100%',
  height: 140,
  objectFit: 'contain',
  background: tokens.color.fog,
  border: `1px solid ${tokens.color.border}`,
});
export const imageEmpty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: tokens.space[2],
  width: '100%',
  minHeight: 108,
  border: `1px dashed ${tokens.color.input}`,
  background: tokens.color.surface,
  color: tokens.color.primary,
  font: 'inherit',
  fontWeight: 500,
  cursor: 'pointer',
  selectors: {
    '&:hover:not(:disabled)': {
      borderColor: tokens.color.primary,
      background: tokens.color.accent,
    },
    '&:focus-visible': focusRing,
    '&:disabled': { opacity: 0.6, cursor: 'default' },
  },
});
export const gallery = style({
  display: 'grid',
  gap: tokens.space[3],
  gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
  alignContent: 'start',
  minHeight: 200,
  maxHeight: '50dvh',
  overflowY: 'auto',
  padding: 4,
});
export const galleryItem = style({
  display: 'grid',
  gap: tokens.space[1],
  alignContent: 'start',
  minWidth: 0,
  padding: 0,
  border: 0,
  background: 'transparent',
  color: tokens.color.text,
  font: 'inherit',
  fontSize: '0.75rem',
  textAlign: 'left',
  cursor: 'pointer',
});
globalStyle(`${galleryItem} > img`, {
  width: '100%',
  aspectRatio: '4 / 3',
  objectFit: 'contain',
  background: tokens.color.fog,
  border: `1px solid ${tokens.color.border}`,
  boxSizing: 'border-box',
});
globalStyle(`${galleryItem} > span`, {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
globalStyle(`${galleryItem}:hover > img, ${galleryItem}[aria-pressed="true"] > img`, {
  borderColor: tokens.color.primary,
  outline: `2px solid ${tokens.color.primary}`,
  outlineOffset: -2,
});
globalStyle(`${galleryItem}:focus-visible`, focusRing);
export const checkbox = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  cursor: 'pointer',
});
globalStyle(`${checkbox} [data-slot="checkbox"]`, { borderRadius: 0 });
globalStyle(`${checkbox} svg`, { width: 12, height: 12 });

const notice = style({
  padding: `${tokens.space[3]} ${tokens.space[4]}`,
  border: `1px solid ${tokens.color.border}`,
  borderRadius: tokens.radius,
  background: tokens.color.surface,
});
export const alert = styleVariants({
  error: [
    notice,
    {
      background: statusColors.danger.background,
      borderColor: statusColors.danger.border,
      color: statusColors.danger.text,
    },
  ],
  ok: [
    notice,
    {
      background: statusColors.info.background,
      borderColor: tokens.color.primary,
      color: statusColors.info.text,
    },
  ],
  info: [
    notice,
    { background: statusColors.info.background, borderColor: statusColors.info.border },
  ],
});
/*
 * Etiquetas: <Badge tone> marca o tom em data-tone, porque a classe da biblioteca não
 * aceita outra junto.
 */
for (const [tone, { background, border, text }] of Object.entries(statusColors))
  globalStyle(`span[data-tone="${tone}"]`, {
    background,
    borderColor: border,
    color: text,
  });

/*
 * Ajustes sobre o @openlab-ui/react 0.0.4: ghost sem o fundo nativo do <button> e links
 * com aparência de botão sem sublinhado.
 */
export const buttonLink = style({ textDecoration: 'none' });
/* Ação secundária: contorno e texto na cor de ação. */
const outlined = {
  background: 'transparent',
  color: tokens.color.primary,
  borderColor: tokens.color.primary,
} as const;
export const buttonLinkSecondary = style({
  ...outlined,
  selectors: {
    '&:hover': { background: tokens.color.accent, color: tokens.color.onAccent },
  },
});
globalStyle('[data-variant="secondary"]', outlined);
globalStyle('[data-variant="secondary"]:hover', {
  background: tokens.color.accent,
  color: tokens.color.onAccent,
});
export const buttonLinkGhost = style({
  borderColor: 'transparent',
  selectors: { '&:hover': { borderColor: tokens.color.primary } },
});
globalStyle('[data-variant="ghost"]', {
  background: 'transparent',
  borderColor: 'transparent',
  color: 'inherit',
});
globalStyle('[data-variant="ghost"]:hover', { borderColor: tokens.color.primary });
export const selectPopup = style({
  backgroundColor: tokens.color.surface,
  boxShadow: `0 0 0 1px ${tokens.color.border}, ${shadow}`,
});
globalStyle(`${selectPopup} [data-highlighted]`, {
  backgroundColor: tokens.color.accent,
  color: tokens.color.onAccent,
});

/*
 * ------------------------------------------------------------------ abas, opções e menus
 */
export const tabs = style({ display: 'block' });
export const tabList = style({
  display: 'flex',
  width: '100%',
  height: 40,
  boxSizing: 'border-box',
  padding: `0 ${tokens.space[2]}`,
  borderBottom: `1px solid ${tokens.color.border}`,
});
export const tab = style({
  position: 'relative',
  flex: '1 1 auto',
  border: 0,
  background: 'transparent',
  padding: '0 4px',
  font: 'inherit',
  fontSize: '0.8125rem',
  color: tokens.color.muted,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover': { color: tokens.color.text },
    '&:focus-visible': focusRing,
    '&[data-active]': { color: tokens.color.primary, fontWeight: 500 },
  },
});
export const segment = style({ color: tokens.color.muted, cursor: 'pointer' });
/* O sublinhado da aba ativa vem da biblioteca; aqui só encosta na borda da lista. */
globalStyle(`${tabList} ${tab}::after`, {
  bottom: -1,
  backgroundColor: tokens.color.primary,
});
globalStyle(`${segment}[aria-pressed="true"]`, {
  background: tokens.color.primary,
  color: tokens.color.onPrimary,
});
export const menuPopup = style({
  background: tokens.color.surface,
  border: `1px solid ${tokens.color.border}`,
  borderRadius: tokens.radius,
  padding: tokens.space[1],
  minWidth: 200,
  boxShadow: shadow,
  outline: 'none',
});
export const menuItem = style({
  display: 'flex',
  alignItems: 'center',
  gap: tokens.space[2],
  minHeight: 32,
  padding: `0 ${tokens.space[3]}`,
  color: tokens.color.text,
  textDecoration: 'none',
  cursor: 'pointer',
  outline: 'none',
  selectors: {
    '&[data-highlighted]': { background: tokens.color.accent },
    '&[data-checked]': {
      fontWeight: 500,
      background: tokens.color.accent,
      color: tokens.color.onAccent,
    },
    '&[data-danger]': { color: tokens.color.danger },
    '&[data-disabled]': { opacity: 0.5, cursor: 'default' },
  },
});
export const menuSeparator = style({
  height: 1,
  margin: `${tokens.space[1]} 0`,
  background: tokens.color.border,
});
export const menuKeys = style({
  marginLeft: 'auto',
  paddingLeft: tokens.space[5],
  font: 'inherit',
  fontSize: '0.75rem',
  color: tokens.color.muted,
  whiteSpace: 'nowrap',
});
export const srOnly = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
});

/* ------------------------------------------------------------------ acesso */

/** Telas de fora do painel: abrindo, sem acesso, login refeito. */
export const gate = style({
  maxWidth: '36rem',
  margin: '18vh auto 0',
  padding: tokens.space[5],
  display: 'grid',
  gap: tokens.space[4],
});
export const stack = style({ display: 'grid', gap: tokens.space[4] });
export const definitions = style({ display: 'grid', gap: tokens.space[3], margin: 0 });
globalStyle(`${definitions} dt`, { fontWeight: 500 });
globalStyle(`${definitions} dd`, { margin: 0, color: tokens.color.muted });
export const secret = style({
  display: 'block',
  padding: tokens.space[3],
  fontSize: '1.125rem',
  background: tokens.color.fog,
  userSelect: 'all',
  overflowWrap: 'anywhere',
});
export const account = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[2],
});
export const accountName = style({ minWidth: 0, overflowWrap: 'anywhere' });
