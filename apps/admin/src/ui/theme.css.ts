import { globalStyle } from '@vanilla-extract/css';
import { defaultTheme } from '@openlab-ui/core/theme/default.css';
import { vars } from '@openlab-ui/core/theme/theme-contract.css';
import { alpha } from './alpha';

/**
 * Tokens do admin: nomes do admin para o contrato do OpenLab UI (@openlab-ui/core). Nenhuma cor é definida aqui;
 * o sistema é monocromático, com cantos retos e Geist Mono, e o vermelho aparece só em erro e ação destrutiva.
 */
export const theme = defaultTheme;
export const tokens = {
  color: {
    background: vars.color.background, surface: vars.color.card, text: vars.color.foreground, muted: vars.color.mutedForeground,
    fog: vars.color.muted, border: vars.color.border, input: vars.color.input, ring: vars.color.ring,
    primary: vars.color.primary, onPrimary: vars.color.primaryForeground, danger: vars.color.destructive,
  },
  radius: vars.radius.base,
  space: { 1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem', 5: '1.5rem', 6: '2rem' },
  font: vars.font.body,
} as const;
export const focusRing = { outline: 'none', borderColor: tokens.color.ring, boxShadow: `0 0 0 3px ${alpha(tokens.color.ring, 50)}` } as const;

globalStyle('body', { margin: 0, fontSize: '0.875rem', lineHeight: 1.5 });
globalStyle('a', { color: 'inherit', textUnderlineOffset: 4 });
globalStyle('h1, h2, h3', { margin: 0, lineHeight: 1.25, fontWeight: 500 });
globalStyle('h1', { fontSize: '1.5rem' });
globalStyle('h2', { fontSize: '1rem' });
globalStyle('strong', { fontWeight: 500 });
globalStyle('ul', { margin: 0, paddingLeft: '1.25rem' });
globalStyle('p', { margin: 0 });
globalStyle('code, pre', { fontFamily: 'inherit' });
