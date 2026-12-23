import { toStruct, toTimestamp } from '../shared.js';
import { KINDS, type KindSpec } from '../application/kinds.js';
import type { schema } from '../infrastructure/db.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const actorOf = (a?: { id?: string; displayName?: string }) => a?.displayName || a?.id || undefined;

export const versionSummary = (v: any, spec: KindSpec = KINDS.PAGE) => v && ({
  id: v.id, kind: `CONTENT_KIND_${spec.kind}`, itemId: v[spec.headFk], versionNumber: v.versionNumber, status: `VERSION_STATUS_${v.status}`,
  changeNote: v.changeNote ?? '', publishAt: toTimestamp(v.publishAt), publishedAt: toTimestamp(v.publishedAt),
  createdBy: v.createdBy ?? '', createdAt: toTimestamp(v.createdAt), rowVersion: v.rowVersion,
});

export function pageMessage(v: {
  page: typeof schema.page.$inferSelect; title: string;
  routes: { locale: string; slug: string; fullPath: string; isPattern: boolean; enabled: boolean }[];
  published: any; draft: any;
}) {
  return {
    id: v.page.id, siteId: v.page.siteId, parentPageId: v.page.parentPageId ?? '', pageType: v.page.pageType,
    templateId: v.page.templateId ?? '', themeId: v.page.themeId ?? '', active: v.page.isActive,
    routes: v.routes, publishedVersion: versionSummary(v.published), draftVersion: versionSummary(v.draft), rowVersion: v.page.rowVersion,
  };
}

export function fragmentMessage(v: { fragment: typeof schema.fragment.$inferSelect; published: any; draft: any }) {
  const f = v.fragment;
  return {
    id: f.id, kind: 'CONTENT_KIND_FRAGMENT', siteId: f.siteId, code: f.code, name: f.name, attributes: toStruct({ placement: f.placement ?? {} }),
    publishedVersion: versionSummary(v.published, KINDS.FRAGMENT), draftVersion: versionSummary(v.draft, KINDS.FRAGMENT), rowVersion: f.rowVersion,
  };
}

export { toStruct };
