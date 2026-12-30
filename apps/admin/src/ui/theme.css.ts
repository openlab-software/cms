import { createTheme, globalStyle } from '@vanilla-extract/css';
import { defaultTheme } from '@openlab-ui/core/theme/default.css';
import { vars } from '@openlab-ui/core/theme/theme-contract.css';
import { alpha } from './alpha';
import { LIBRARY_VARIABLE_PREFIX } from './library';

/**
 * Cores do Manual de Identidade Visual do OpenLab aplicadas ao contrato do OpenLab UI
 * (@openlab-ui/core): a biblioteca inteira passa a usá-las. É o único lugar do admin que
 * define cores. Cantos retos e Geist Mono continuam
 * vindo da biblioteca.
 * As telas têm no máximo dois fundos: Floresta Noturna (menu e barra do editor) e a área
 * de trabalho clara.
 */
const palette = {
  deepGreen: '#0F6E56',
  mint: '#5DCAA5',
  forestNight: '#0D1F1A',
  mist: '#E1F5EE',
  mediumGreen: '#4A7A6A',
  typeBlack: '#111111',
  lineDark: '#1E4035',
  mintBody: '#A0C4B8',
  cardDark: '#132923',
  white: '#FFFFFF',
  // Derivadas do manual: fundos e linhas claras com o mesmo matiz.
  canvas: '#F1F7F4',
  line: '#D3E2DC',
  field: '#A8C3B8',
  mutedText: '#4A665C',
} as const;
const charts = {
  chart1: palette.deepGreen,
  chart2: palette.mint,
  chart3: palette.mediumGreen,
  chart4: palette.mintBody,
  chart5: palette.forestNight,
};
const darkSidebar = {
  sidebar: palette.forestNight,
  sidebarForeground: '#F0F0F0',
  sidebarPrimary: palette.mint,
  sidebarPrimaryForeground: palette.forestNight,
  sidebarAccent: palette.lineDark,
  sidebarAccentForeground: palette.mint,
  sidebarBorder: palette.lineDark,
  sidebarRing: palette.mint,
};

const lightTheme = createTheme(vars.color, {
  background: palette.white,
  foreground: palette.typeBlack,
  card: palette.white,
  cardForeground: palette.typeBlack,
  popover: palette.white,
  popoverForeground: palette.typeBlack,
  primary: palette.deepGreen,
  primaryForeground: palette.white,
  secondary: palette.mist,
  secondaryForeground: palette.deepGreen,
  muted: palette.canvas,
  mutedForeground: palette.mutedText,
  accent: palette.mist,
  accentForeground: palette.deepGreen,
  destructive: '#C62828',
  border: palette.line,
  input: palette.field,
  ring: palette.deepGreen,
  ...charts,
  ...darkSidebar,
});
/** Classes do <html>: a biblioteca (fonte e cantos) e, por cima, as cores da marca. */
export const theme = [defaultTheme, lightTheme];
/** Região escura: os componentes da biblioteca dentro dela trocam de cor sozinhos. */
export const darkRegion = createTheme(vars.color, {
  background: palette.forestNight,
  foreground: '#F0F0F0',
  card: palette.cardDark,
  cardForeground: '#F0F0F0',
  popover: palette.cardDark,
  popoverForeground: '#F0F0F0',
  primary: palette.mint,
  primaryForeground: palette.forestNight,
  secondary: palette.lineDark,
  secondaryForeground: palette.mist,
  muted: palette.lineDark,
  mutedForeground: palette.mintBody,
  accent: palette.lineDark,
  accentForeground: palette.mint,
  destructive: '#FF6B6B',
  border: palette.lineDark,
  input: palette.mediumGreen,
  ring: palette.mint,
  ...charts,
  ...darkSidebar,
});
/**
 * O CSS compilado do @openlab-ui/react usa outros nomes para as mesmas variáveis: um
 * prefixo e a posição da cor no contrato, em base 36.
 * Esta ponte faz a biblioteca ler as cores acima. O prefixo muda se a versão da
 * biblioteca mudar; o vite.config.ts confere e falha o build.
 */
const libraryVariables = Object.fromEntries(
  Object.values(vars.color).map((color, i) => [
    `${LIBRARY_VARIABLE_PREFIX}${i.toString(36)}`,
    color,
  ]),
);
globalStyle(`:root body, :root #root > div, :root .${darkRegion}`, {
  vars: libraryVariables,
});

/**
 * Cores de situação. O texto sempre diz a situação; a cor só ajuda a achar. O âmbar não
 * vem do manual, que não tem cor de atenção.
 */
export const statusColors = {
  ok: { background: palette.deepGreen, border: palette.deepGreen, text: palette.white },
  info: { background: palette.mist, border: '#9FE1CB', text: palette.deepGreen },
  warn: { background: '#FFF3D1', border: '#E6C878', text: '#7A4F00' },
  danger: { background: '#FFF0F0', border: '#FFAAAA', text: '#C62828' },
  neutral: { background: '#ECEFED', border: '#D5DCD8', text: '#454F4B' },
} as const;
export const shadow = '0 4px 16px rgba(13,31,26,.12)';
export const tokens = {
  color: {
    background: vars.color.background,
    surface: vars.color.card,
    text: vars.color.foreground,
    muted: vars.color.mutedForeground,
    fog: vars.color.muted,
    border: vars.color.border,
    input: vars.color.input,
    ring: vars.color.ring,
    primary: vars.color.primary,
    onPrimary: vars.color.primaryForeground,
    accent: vars.color.accent,
    onAccent: vars.color.accentForeground,
    danger: vars.color.destructive,
  },
  radius: vars.radius.base,
  space: { 1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem', 5: '1.5rem', 6: '2rem' },
  font: vars.font.body,
} as const;
export const focusRing = {
  outline: 'none',
  borderColor: tokens.color.ring,
  boxShadow: `0 0 0 3px ${alpha(tokens.color.ring, 50)}`,
} as const;

globalStyle('body', { margin: 0, fontSize: '0.875rem', lineHeight: 1.5 });
globalStyle('a', { color: 'inherit', textUnderlineOffset: 4 });
/* Mãozinha em tudo que se clica. O :where deixa qualquer classe trocar o cursor. */
const CLICKABLE = [
  'a[href]',
  'button',
  'summary',
  'select',
  'label:has(input:is([type="checkbox"], [type="radio"], [type="file"]))',
  'input:is([type="checkbox"], [type="radio"], [type="file"], [type="range"])',
  'input:is([type="color"], [type="button"], [type="submit"])',
  '[role="button"], [role="link"], [role="tab"], [role="switch"]',
  '[role="checkbox"], [role="radio"], [role="slider"]',
].join(', ');
globalStyle(`:where(${CLICKABLE})`, { cursor: 'pointer' });
// itens de menu e de lista: a biblioteca força a seta neles
globalStyle('html [role^="menuitem"], html [role="option"]', { cursor: 'pointer' });
globalStyle(':where(:disabled, [aria-disabled="true"], [data-disabled])', {
  cursor: 'default',
});
globalStyle('h1, h2, h3', { margin: 0, lineHeight: 1.25, fontWeight: 500 });
globalStyle('h1', { fontSize: '1.5rem' });
globalStyle('::selection', { background: palette.mint, color: palette.forestNight });
globalStyle('html', {
  accentColor: tokens.color.primary,
  scrollbarColor: `${tokens.color.input} transparent`,
});
globalStyle('h2', { fontSize: '1rem' });
globalStyle('strong', { fontWeight: 500 });
globalStyle('ul', { margin: 0, paddingLeft: '1.25rem' });
globalStyle('p', { margin: 0 });
globalStyle('code, pre', { fontFamily: 'inherit' });
