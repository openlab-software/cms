/**
 * Documento de uma versão de página (o que o editor lê e altera por JSON Patch).
 * Árvore única para todos os idiomas; textos traduzidos ficam em
 * `translations[locale][blockId]`.
 */
import { createHash } from 'node:crypto';
import type { BlockLayout, ThemeTokens } from '@cms/layout-engine';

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
  /**
   * Só em temas: valor de cada opção (as chaves estão em THEME_TOKENS, no
   * @cms/layout-engine).
   */
  tokens?: ThemeTokens;
}

export const emptyDocument = (locale: string, title: string): PageDocument => ({
  tree: [],
  locales: { [locale]: { title } },
  translations: {},
});

export const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('base64');

/**
 * Hash estável (chaves ordenadas) para detectar mudança de conteúdo e tradução
 * desatualizada.
 */
export function stableHash(value: unknown): string {
  const normalize = (input: unknown): unknown =>
    Array.isArray(input)
      ? input.map(normalize)
      : input && typeof input === 'object'
        ? Object.fromEntries(
            Object.keys(input as object)
              .sort()
              .map((key) => [key, normalize((input as Record<string, unknown>)[key])]),
          )
        : input;
  return sha256(JSON.stringify(normalize(value)));
}

export function walk(
  nodes: BlockNode[],
  visit: (node: BlockNode, parent: BlockNode | null) => void,
  parent: BlockNode | null = null,
) {
  for (const node of nodes) {
    visit(node, parent);
    if (node.children) walk(node.children, visit, node);
  }
}

/**
 * Só as props traduzíveis (marcadas com x-translatable no JSON Schema do tipo de bloco).
 */
export function pickTranslatable(
  props: Record<string, unknown>,
  translatable: Set<string>,
) {
  const out: Record<string, unknown> = {};
  for (const key of translatable) if (props[key] !== undefined) out[key] = props[key];
  return out;
}

export function translatableFields(propsSchema: unknown): Set<string> {
  const props =
    (propsSchema as { properties?: Record<string, { 'x-translatable'?: boolean }> })
      ?.properties ?? {};
  return new Set(
    Object.entries(props)
      .filter(([, propertySchema]) => propertySchema?.['x-translatable'])
      .map(([key]) => key),
  );
}
