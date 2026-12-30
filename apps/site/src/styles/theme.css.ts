import { DEFAULT_THEME, themeVariables } from '@cms/layout-engine';
import { globalStyle } from '@vanilla-extract/css';

/**
 * Variáveis do tema (--cms-*), as mesmas que os blocos de plugins leem. Aqui ficam só os
 * valores padrão, que vêm do @cms/layout-engine; o tema publicado no admin chega com a
 * página e
 * vence estes (Layout.astro).
 */
export const vars = {
  color: {
    text: 'var(--cms-color-text)',
    muted: 'var(--cms-color-muted)',
    primary: 'var(--cms-color-primary)',
    onPrimary: 'var(--cms-color-on-primary)',
    surface: 'var(--cms-color-surface)',
    background: 'var(--cms-color-background)',
    border: 'var(--cms-color-border)',
  },
  font: {
    body: 'var(--cms-font-body)',
    heading: 'var(--cms-font-heading)',
    headingWeight: 'var(--cms-font-heading-weight)',
    sm: 'var(--cms-font-sm)',
    md: 'var(--cms-font-md)',
    lg: 'var(--cms-font-lg)',
    xl: 'var(--cms-font-xl)',
    xxl: 'var(--cms-font-xxl)',
  },
  space: {
    xs: 'var(--cms-space-xs)',
    sm: 'var(--cms-space-sm)',
    md: 'var(--cms-space-md)',
    lg: 'var(--cms-space-lg)',
    xl: 'var(--cms-space-xl)',
  },
  radius: 'var(--cms-radius)',
  container: 'var(--cms-container)',
};
globalStyle(':root', { vars: themeVariables(DEFAULT_THEME) });
globalStyle('*, *::before, *::after', { boxSizing: 'border-box' });
globalStyle('body', {
  margin: 0,
  fontFamily: vars.font.body,
  fontSize: vars.font.md,
  color: vars.color.text,
  background: vars.color.background,
  lineHeight: 1.55,
});
globalStyle('img', { maxWidth: '100%', height: 'auto' });
globalStyle('a', { color: vars.color.primary });
globalStyle(
  ':where(a[href], button, summary, select, [role="button"], [role="tab"], ' +
    'input:is([type="checkbox"], [type="radio"], [type="file"], [type="submit"]), ' +
    'label:has(input:is([type="checkbox"], [type="radio"], [type="file"])))',
  { cursor: 'pointer' },
);
globalStyle(':where(:disabled, [aria-disabled="true"])', { cursor: 'default' });
globalStyle('.visually-hidden', {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
});
globalStyle(':focus-visible', { outline: '3px solid oklch(0.708 0 0 / 50%)' });
globalStyle('h1, h2, h3, h4', {
  fontFamily: vars.font.heading,
  fontWeight: vars.font.headingWeight,
});
