/**
 * Tipos publicáveis que já usam o padrão único de versionamento.
 * Cada tipo informa onde ficam a cabeça (o item) e as versões; o VersionsService faz o
 * resto.
 * O conteúdo é uma árvore de blocos (página, fragmento) ou uma lista de valores (tema).
 * TEMPLATE, MENU e FORM entram adicionando uma entrada aqui.
 */
import { schema } from '#infrastructure/db.js';
import { unimplemented } from '#shared.js';

export type VersionedKind = 'PAGE' | 'FRAGMENT' | 'THEME';

export interface KindSpec {
  kind: VersionedKind;
  label: string;
  /* eslint-disable @typescript-eslint/no-explicit-any */
  head: any;
  version: any;
  /** Nome da propriedade Drizzle que liga a versão à cabeça (pageId, fragmentId). */
  headFk: string;
  /* eslint-enable @typescript-eslint/no-explicit-any */
  /** Dono da árvore de blocos; null = o conteúdo são os valores do tema (theme_token). */
  ownerKind: 'PAGE_VERSION' | 'FRAGMENT_VERSION' | null;
  /** Título e SEO por idioma ficam em page_version_locale. */
  hasLocaleFields: boolean;
  eventPrefix: string;
}

export const KINDS: Record<VersionedKind, KindSpec> = {
  PAGE: {
    kind: 'PAGE',
    label: 'Página',
    head: schema.page,
    version: schema.pageVersion,
    headFk: 'pageId',
    ownerKind: 'PAGE_VERSION',
    hasLocaleFields: true,
    eventPrefix: 'content.page',
  },
  FRAGMENT: {
    kind: 'FRAGMENT',
    label: 'Fragmento',
    head: schema.fragment,
    version: schema.fragmentVersion,
    headFk: 'fragmentId',
    ownerKind: 'FRAGMENT_VERSION',
    hasLocaleFields: false,
    eventPrefix: 'content.fragment',
  },
  THEME: {
    kind: 'THEME',
    label: 'Tema',
    head: schema.theme,
    version: schema.themeVersion,
    headFk: 'themeId',
    ownerKind: null,
    hasLocaleFields: false,
    eventPrefix: 'content.theme',
  },
};

export function specOf(kind: string | undefined): KindSpec {
  const kindName = (kind ?? '').replace(/^CONTENT_KIND_/, '');
  const spec = KINDS[kindName as VersionedKind];
  if (!spec)
    throw unimplemented(
      `Versionamento de ${kindName || 'tipo não informado'} ainda não está ` +
        'disponível (o ' +
        'padrão já existe no banco)',
    );
  return spec;
}
