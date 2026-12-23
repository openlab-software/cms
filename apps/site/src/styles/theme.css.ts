import { createGlobalTheme, globalStyle } from '@vanilla-extract/css';

/**
 * Contrato tipado de tokens do tema. Expostos também como variáveis --cms-* para que blocos de plugins
 * (CSS simples) usem os mesmos valores. Os valores padrão são os do OpenLab UI (DESIGN.md em openlab-software/ui). Na versão completa, os valores vêm do tema publicado.
 */
export const vars = createGlobalTheme(':root', {
  color: {
    text: 'oklch(0.145 0 0)', muted: 'oklch(0.556 0 0)', primary: 'oklch(0.205 0 0)', onPrimary: 'oklch(0.985 0 0)', surface: 'oklch(1 0 0)',
    background: 'oklch(1 0 0)', border: 'oklch(0.922 0 0)', surfaceAlt: 'oklch(0.97 0 0)',
  },
  font: { body: "'Geist Mono Variable', monospace", sm: '0.875rem', md: '1rem', lg: '1.125rem', xl: '1.5rem', xxl: '2.25rem' },
  space: { xs: '4px', sm: '8px', md: '16px', lg: '32px', xl: '64px' },
  radius: '0',
  container: '1200px',
});

const alias: Record<string, string> = {
  '--cms-color-text': vars.color.text, '--cms-color-muted': vars.color.muted, '--cms-color-primary': vars.color.primary,
  '--cms-color-on-primary': vars.color.onPrimary, '--cms-color-surface': vars.color.surface, '--cms-color-border': vars.color.border,
  '--cms-font-sm': vars.font.sm, '--cms-font-lg': vars.font.lg, '--cms-font-xl': vars.font.xl, '--cms-font-xxl': vars.font.xxl,
  '--cms-space-sm': vars.space.sm, '--cms-space-md': vars.space.md, '--cms-space-lg': vars.space.lg, '--cms-radius': vars.radius,
  '--cms-gap': vars.space.md,
};
globalStyle(':root', { vars: alias });
globalStyle('*, *::before, *::after', { boxSizing: 'border-box' });
globalStyle('body', { margin: 0, fontFamily: vars.font.body, color: vars.color.text, background: vars.color.background, lineHeight: 1.55 });
globalStyle('img', { maxWidth: '100%', height: 'auto' });
globalStyle('a', { color: vars.color.primary });
globalStyle('.visually-hidden', { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' });
globalStyle(':focus-visible', { outline: '3px solid oklch(0.708 0 0 / 50%)' });
globalStyle('h1, h2, h3, h4', { fontWeight: 500 });
