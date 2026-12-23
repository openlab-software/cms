/**
 * Tipos publicáveis com árvore de blocos que já usam o padrão único de versionamento.
 * Cada tipo informa onde ficam a cabeça (o item) e as versões; o VersionsService faz o resto.
 * TEMPLATE, MENU, THEME e FORM entram adicionando uma entrada aqui.
 */
import { schema } from '#infrastructure/db.js';
import { unimplemented } from '#shared.js';

export type TreeKind = 'PAGE' | 'FRAGMENT';

export interface KindSpec {
  kind: TreeKind;
  label: string;
  /* eslint-disable @typescript-eslint/no-explicit-any */
  head: any;
  version: any;
  /** Nome da propriedade Drizzle que liga a versão à cabeça (pageId, fragmentId). */
  headFk: string;
  /* eslint-enable @typescript-eslint/no-explicit-any */
  ownerKind: 'PAGE_VERSION' | 'FRAGMENT_VERSION';
  /** Título e SEO por idioma ficam em page_version_locale. */
  hasLocaleFields: boolean;
  eventPrefix: string;
}

export const KINDS: Record<TreeKind, KindSpec> = {
  PAGE: {
    kind: 'PAGE', label: 'Página', head: schema.page, version: schema.pageVersion, headFk: 'pageId',
    ownerKind: 'PAGE_VERSION', hasLocaleFields: true, eventPrefix: 'content.page',
  },
  FRAGMENT: {
    kind: 'FRAGMENT', label: 'Fragmento', head: schema.fragment, version: schema.fragmentVersion, headFk: 'fragmentId',
    ownerKind: 'FRAGMENT_VERSION', hasLocaleFields: false, eventPrefix: 'content.fragment',
  },
};

export function specOf(kind: string | undefined): KindSpec {
  const kindName = (kind ?? '').replace(/^CONTENT_KIND_/, '');
  const spec = KINDS[kindName as TreeKind];
  if (!spec) throw unimplemented(`Versionamento de ${kindName || 'tipo não informado'} ainda não está disponível (o padrão já existe no banco)`);
  return spec;
}
