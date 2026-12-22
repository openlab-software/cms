/**
 * Documento de uma versão de página (o que o editor lê e altera por JSON Patch).
 * Árvore única para todos os idiomas; textos traduzidos ficam em `translations[locale][blockId]`.
 */
import { createHash } from 'node:crypto';
import type { BlockLayout } from '@cms/layout-engine';

export interface BlockNode {
  id: string;
  type: string;
  name?: string | null;
  props: Record<string, unknown>;
  dataSourceId?: string | null;
  locked?: boolean;
  hidden?: boolean;
  slot?: string;
  layout?: Record<string, BlockLayout>;
  children?: BlockNode[];
}

export interface LocaleFields {
  title: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  sitemapInclude?: boolean;
}

export interface PageDocument {
  tree: BlockNode[];
  locales: Record<string, LocaleFields>;
  translations: Record<string, Record<string, Record<string, unknown>>>;
}

export const emptyDocument = (locale: string, title: string): PageDocument => ({
  tree: [],
  locales: { [locale]: { title } },
  translations: {},
});

export const sha256 = (s: string) => createHash('sha256').update(s).digest('base64');

/** Hash estável (chaves ordenadas) para detectar mudança de conteúdo e tradução desatualizada. */
export function stableHash(v: unknown): string {
  const norm = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(norm)
      : x && typeof x === 'object'
        ? Object.fromEntries(Object.keys(x as object).sort().map((k) => [k, norm((x as Record<string, unknown>)[k])]))
        : x;
  return sha256(JSON.stringify(norm(v)));
}

export function walk(nodes: BlockNode[], fn: (n: BlockNode, parent: BlockNode | null) => void, parent: BlockNode | null = null) {
  for (const n of nodes) {
    fn(n, parent);
    if (n.children) walk(n.children, fn, n);
  }
}

/** Só as props traduzíveis (marcadas com x-translatable no JSON Schema do tipo de bloco). */
export function pickTranslatable(props: Record<string, unknown>, translatable: Set<string>) {
  const out: Record<string, unknown> = {};
  for (const k of translatable) if (props[k] !== undefined) out[k] = props[k];
  return out;
}

export function translatableFields(propsSchema: unknown): Set<string> {
  const props = (propsSchema as { properties?: Record<string, { 'x-translatable'?: boolean }> })?.properties ?? {};
  return new Set(Object.entries(props).filter(([, s]) => s?.['x-translatable']).map(([k]) => k));
}
