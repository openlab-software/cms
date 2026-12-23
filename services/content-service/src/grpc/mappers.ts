import { toStruct, toTimestamp } from '#shared.js';
import { KINDS, type KindSpec } from '#application/kinds.js';
import type { ThemeView } from '#application/themes.service.js';
import type { schema } from '#infrastructure/db.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const actorOf = (actor?: { id?: string; displayName?: string }) =>
  actor?.displayName || actor?.id || undefined;

export const versionSummary = (version: any, spec: KindSpec = KINDS.PAGE) =>
  version && {
    id: version.id,
    kind: `CONTENT_KIND_${spec.kind}`,
    itemId: version[spec.headFk],
    versionNumber: version.versionNumber,
    status: `VERSION_STATUS_${version.status}`,
    changeNote: version.changeNote ?? '',
    publishAt: toTimestamp(version.publishAt),
    publishedAt: toTimestamp(version.publishedAt),
    createdBy: version.createdBy ?? '',
    createdAt: toTimestamp(version.createdAt),
    rowVersion: version.rowVersion,
  };

export function pageMessage(view: {
  page: typeof schema.page.$inferSelect;
  title: string;
  routes: {
    locale: string;
    slug: string;
    fullPath: string;
    isPattern: boolean;
    enabled: boolean;
  }[];
  published: any;
  draft: any;
}) {
  return {
    id: view.page.id,
    siteId: view.page.siteId,
    parentPageId: view.page.parentPageId ?? '',
    pageType: view.page.pageType,
    templateId: view.page.templateId ?? '',
    themeId: view.page.themeId ?? '',
    active: view.page.isActive,
    routes: view.routes,
    publishedVersion: versionSummary(view.published),
    draftVersion: versionSummary(view.draft),
    rowVersion: view.page.rowVersion,
    title: view.title,
  };
}

export function fragmentMessage(view: {
  fragment: typeof schema.fragment.$inferSelect;
  published: any;
  draft: any;
}) {
  const fragment = view.fragment;
  return {
    id: fragment.id,
    kind: 'CONTENT_KIND_FRAGMENT',
    siteId: fragment.siteId,
    code: fragment.code,
    name: fragment.name,
    attributes: toStruct({ placement: fragment.placement ?? {} }),
    publishedVersion: versionSummary(view.published, KINDS.FRAGMENT),
    draftVersion: versionSummary(view.draft, KINDS.FRAGMENT),
    rowVersion: fragment.rowVersion,
  };
}

export function themeMessage(view: ThemeView) {
  return {
    id: view.theme.id,
    kind: 'CONTENT_KIND_THEME',
    siteId: view.theme.siteId,
    code: '',
    name: view.theme.name,
    attributes: toStruct({
      isDefault: view.theme.isDefault,
      publishedTokens: view.publishedTokens,
      draftTokens: view.draftTokens,
    }),
    publishedVersion: versionSummary(view.published, KINDS.THEME),
    draftVersion: versionSummary(view.draft, KINDS.THEME),
    rowVersion: view.theme.rowVersion,
  };
}

export { toStruct };
