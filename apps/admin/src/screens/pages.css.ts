import { globalStyle, keyframes, style } from '@vanilla-extract/css';
import { focusRing, tokens } from '@/ui/theme.css';

const COMPACT = '(max-width: 760px)';

/* ------------------------------------------------------------------ busca e filtros */
export const toolbar = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(200px, 1fr) 200px auto',
  alignItems: 'end',
  gap: tokens.space[4],
  '@media': { [COMPACT]: { gridTemplateColumns: 'minmax(0, 1fr) auto' } },
});
export const toolbarSearch = style({
  '@media': { [COMPACT]: { gridColumn: '1 / -1' } },
});
export const viewSwitch = style({ display: 'flex', alignItems: 'center', height: 36 });
export const summary = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: `${tokens.space[1]} ${tokens.space[4]}`,
});

/* ------------------------------------------------------------------ galeria */
export const gallery = style({
  display: 'grid',
  gap: tokens.space[5],
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))',
  listStyle: 'none',
  margin: 0,
  padding: 0,
});
export const item = style({
  position: 'relative',
  display: 'grid',
  gridTemplateRows: 'auto 1fr auto',
  minWidth: 0,
  background: tokens.color.surface,
  outline: `1px solid ${tokens.color.border}`,
  transition: 'outline-color .15s',
  selectors: {
    '&:hover': { outlineColor: tokens.color.primary },
    '&:has([data-open-page]:focus-visible)': {
      outline: `2px solid ${tokens.color.ring}`,
      outlineOffset: 2,
    },
  },
});
export const itemBody = style({
  display: 'grid',
  alignContent: 'start',
  gap: tokens.space[3],
  padding: tokens.space[4],
  minWidth: 0,
});
/* O link do título cobre o cartão inteiro; as ações ficam por cima dele. */
export const openPage = style({
  fontWeight: 500,
  textDecoration: 'none',
  overflowWrap: 'anywhere',
  selectors: { '&:hover': { textDecoration: 'underline' } },
});
globalStyle(`${item} ${openPage}::after`, {
  content: '""',
  position: 'absolute',
  inset: 0,
});
globalStyle(`${item} ${openPage}:focus-visible`, { outline: 'none' });
export const address = style({
  color: tokens.color.muted,
  fontSize: '0.8125rem',
  overflowWrap: 'anywhere',
});
export const itemFoot = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: tokens.space[2],
  minHeight: 44,
  padding: `0 ${tokens.space[2]} 0 ${tokens.space[4]}`,
  borderTop: `1px solid ${tokens.color.border}`,
});
export const actions = style({
  position: 'relative',
  zIndex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: tokens.space[1],
});
export const siteLink = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: tokens.space[1],
  minHeight: 32,
  padding: `0 ${tokens.space[2]}`,
  fontSize: '0.8125rem',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
  selectors: { '&:hover': { textDecoration: 'underline' }, '&:focus-visible': focusRing },
});

/* ------------------------------------------------------------------ prévia */
const pulse = keyframes({ '50%': { opacity: 0.45 } });
export const preview = style({
  position: 'relative',
  aspectRatio: '16 / 10',
  overflow: 'hidden',
  background: tokens.color.fog,
  borderBottom: `1px solid ${tokens.color.border}`,
});
export const previewWindow = style({
  position: 'absolute',
  inset: 0,
  overflow: 'hidden',
});
export const previewPan = style({
  transform: 'translateY(0)',
  transition: 'transform .3s cubic-bezier(.22,1,.36,1)',
  '@media': {
    '(hover: hover) and (prefers-reduced-motion: no-preference)': {
      selectors: {
        // a espera evita que tudo deslize quando o mouse só está de passagem
        [`${item}:hover &, ${item}:has([data-open-page]:focus-visible) &`]: {
          transform: 'translateY(var(--hidden))',
          transition: 'transform var(--pan) cubic-bezier(.45,0,.55,1) .35s',
        },
      },
    },
  },
});
/* links do conteúdo têm a cor do tema do site, não a do admin */
globalStyle(`${preview} a`, { color: 'var(--cms-color-primary)' });
export const previewPage = style({ transformOrigin: '0 0' });
export const skeleton = style({
  position: 'absolute',
  inset: 0,
  background: tokens.color.accent,
  '@media': {
    '(prefers-reduced-motion: no-preference)': {
      animation: `${pulse} 1.6s ease-in-out infinite`,
    },
  },
});
export const previewNote = style({
  position: 'absolute',
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  color: tokens.color.muted,
  fontSize: '0.8125rem',
});
export const emptyMark = style({
  position: 'absolute',
  bottom: tokens.space[2],
  left: tokens.space[2],
  padding: `${tokens.space[1]} ${tokens.space[3]}`,
  background: tokens.color.surface,
  color: tokens.color.muted,
  border: `1px solid ${tokens.color.border}`,
  fontSize: '0.8125rem',
  whiteSpace: 'nowrap',
});

/* ------------------------------------------------------------------ lista */
export const listPage = style({
  display: 'grid',
  gridTemplateColumns: '112px minmax(160px, 1fr)',
  alignItems: 'center',
  gap: tokens.space[4],
});
globalStyle(`${listPage} ${preview}`, { border: `1px solid ${tokens.color.border}` });
globalStyle(`${listPage} ${emptyMark}`, { display: 'none' });

export const empty = style({
  display: 'grid',
  justifyItems: 'start',
  gap: tokens.space[3],
  padding: tokens.space[6],
  background: tokens.color.surface,
  outline: `1px dashed ${tokens.color.input}`,
});

/* ------------------------------------------------------------------ nova página */
export const newPage = style({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 6fr)',
  alignItems: 'start',
  gap: tokens.space[6],
  '@media': { '(max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)' } },
});
export const birth = style({ display: 'grid', gap: tokens.space[2], margin: 0 });
/* a legenda já diz que ela começa vazia */
globalStyle(`${birth} ${emptyMark}`, { display: 'none' });
globalStyle(`${birth} ${preview}`, { border: `1px solid ${tokens.color.border}` });
export const back = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: tokens.space[2],
  justifySelf: 'start',
  textDecoration: 'none',
  selectors: { '&:hover': { textDecoration: 'underline' }, '&:focus-visible': focusRing },
});
