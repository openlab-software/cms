import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { vars } from './theme.css';

export const container = style({
  maxWidth: vars.container,
  margin: '0 auto',
  paddingInline: vars.space.md,
  width: '100%',
});
export const section = style({ width: '100%' });
export const sectionSpacing = styleVariants({
  NONE: {},
  SM: { paddingBlock: vars.space.md },
  MD: { paddingBlock: vars.space.lg },
  LG: { paddingBlock: vars.space.xl },
});
export const sectionBg = styleVariants({
  NONE: {},
  SURFACE: { background: vars.color.surface },
  PRIMARY: { background: vars.color.primary, color: vars.color.onPrimary },
});
export const heading = style({ margin: 0, lineHeight: 1.2 });
export const richText = style({ maxWidth: '72ch' });
export const button = style({
  display: 'inline-block',
  padding: '10px 18px',
  borderRadius: vars.radius,
  fontWeight: 500,
  textDecoration: 'none',
  border: `1px solid ${vars.color.primary}`,
});
export const buttonVariant = styleVariants({
  PRIMARY: { background: vars.color.primary, color: vars.color.onPrimary },
  SECONDARY: { background: 'transparent', color: vars.color.primary },
});
export const image = style({
  display: 'block',
  width: '100%',
  borderRadius: vars.radius,
  objectFit: 'cover',
});
export const header = style({
  background: vars.color.surface,
  borderBottom: `1px solid ${vars.color.border}`,
});
export const headerInner = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  height: 64,
});
export const brand = style({
  fontWeight: 700,
  color: vars.color.text,
  textDecoration: 'none',
  fontSize: vars.font.lg,
});
export const footer = style({
  borderTop: `1px solid ${vars.color.border}`,
  color: vars.color.muted,
  padding: `${vars.space.lg} 0`,
  marginTop: vars.space.xl,
  fontSize: vars.font.sm,
});
export const notFound = style({ textAlign: 'center', padding: `${vars.space.xl} 0` });

export const navBar = style({
  display: 'flex',
  alignItems: 'center',
  gap: vars.space.md,
  flexWrap: 'wrap',
  minHeight: 48,
});
export const navLinks = style({
  listStyle: 'none',
  display: 'flex',
  flexWrap: 'wrap',
  gap: vars.space.md,
  margin: 0,
  padding: 0,
});
globalStyle(`${navBar} .brand`, {
  display: 'inline-flex',
  alignItems: 'center',
  gap: vars.space.sm,
  fontWeight: 700,
  fontSize: vars.font.lg,
  color: vars.color.text,
  textDecoration: 'none',
});
globalStyle(`${navBar} .brand img`, {
  display: 'block',
  width: 'auto',
  objectFit: 'contain',
});
globalStyle(`${navLinks} a`, {
  color: vars.color.text,
  textDecoration: 'none',
  fontWeight: 500,
});
globalStyle(`${navLinks} a:hover, ${navLinks} a[aria-current="page"]`, {
  textDecoration: 'underline',
  textUnderlineOffset: 4,
});

/* HTML gerado por backends de plugins (sanitizado): tipografia básica do tema */
globalStyle('.plugin-html h2', {
  margin: `0 0 ${vars.space.sm}`,
  fontSize: vars.font.xl,
});
globalStyle('.plugin-html ul', {
  listStyle: 'none',
  padding: 0,
  margin: 0,
  display: 'grid',
  gap: vars.space.sm,
});
globalStyle('.plugin-html li', {
  padding: `${vars.space.sm} ${vars.space.md}`,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  borderRadius: vars.radius,
});
globalStyle('.plugin-html time', {
  color: vars.color.muted,
  fontSize: vars.font.sm,
  marginRight: vars.space.sm,
});
globalStyle(`${footer}[data-fragment]`, { padding: 0 });
