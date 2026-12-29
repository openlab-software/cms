import { eq } from 'drizzle-orm';
import {
  isUuid,
  requestSite,
  siteOfRow,
  type AccessRules,
  type SiteOwner,
} from '@cms/service-kit';
import { specOf } from '#application/kinds.js';
import { schema, type ContentDb } from '#infrastructure/db.js';

interface VersionRef {
  kind: string;
  versionId: string;
}

/** Quem pode chamar o quê: tudo o que a requisição cita tem de ser do site da pessoa. */
export function contentAccess(db: ContentDb): AccessRules {
  const pageSite = siteOfRow(db, schema.page);
  const itemSite = (kind: string, id: string) => siteOfRow(db, specOf(kind).head)(id);
  const versionSite = async ({ kind, versionId }: VersionRef) => {
    const { head, version, headFk } = specOf(kind);
    if (!isUuid(versionId)) return null;
    const [row] = await db
      .select({ siteId: head.siteId })
      .from(version)
      .innerJoin(head, eq(version[headFk], head.id))
      .where(eq(version.id, versionId));
    return (row?.siteId as string) ?? null;
  };
  const byPage: SiteOwner = async (request) => (await pageSite(request.pageId)) ?? null;
  const byItem: SiteOwner = async (request) =>
    (await itemSite(request.kind, request.itemId)) ?? null;
  const byVersion: SiteOwner = (request) =>
    request.ref ? versionSite(request.ref) : null;

  return {
    'SiteService.ResolveSiteByHost': 'public',
    'SiteService.GetSite': requestSite,
    'SiteService.ListSiteLocales': requestSite,
    'PageService.ListPages': requestSite,
    'PageService.GetPage': byPage,
    'PageService.CreatePage': async (request) => [
      request.siteId || null,
      await pageSite(request.parentPageId),
      await pageSite(request.copyFromPageId),
      await siteOfRow(db, schema.template)(request.templateId),
      await siteOfRow(db, schema.theme)(request.themeId),
    ],
    'PageService.SetPageActive': byPage,
    'PageService.SetPageRoute': byPage,
    'PageService.DeletePage': byPage,
    'PublishingService.ListVersions': byItem,
    'PublishingService.CreateDraft': async ({ kind, itemId, basedOnVersionId }) => [
      (await itemSite(kind, itemId)) ?? null,
      basedOnVersionId
        ? await versionSite({ kind, versionId: basedOnVersionId })
        : undefined,
    ],
    'PublishingService.Unpublish': byItem,
    'PublishingService.GetVersion': byVersion,
    'PublishingService.RestoreVersion': byVersion,
    'PublishingService.PatchDraft': byVersion,
    'PublishingService.DiscardDraft': byVersion,
    'PublishingService.ValidateVersion': byVersion,
    'PublishingService.SubmitForReview': byVersion,
    'PublishingService.ReviewVersion': byVersion,
    'PublishingService.Schedule': byVersion,
    'PublishingService.CancelSchedule': byVersion,
    'PublishingService.Publish': byVersion,
    'PublishingService.ListReviewComments': byVersion,
    'PublishingService.AddReviewComment': byVersion,
    'PublishingService.ListReviewQueue': requestSite,
    'WorkflowService.GetWorkflow': requestSite,
    'WorkflowService.UpsertWorkflow': requestSite,
    'ContentItemService.ListItems': requestSite,
    'ContentItemService.CreateItem': requestSite,
    'ContentItemService.GetItem': byItem,
    'ContentItemService.UpdateItem': async ({ item }) =>
      (await itemSite(item?.kind, item?.id)) ?? null,
    'ContentItemService.DeleteItem': byItem,
    'RedirectService.ListRedirects': requestSite,
    'RedirectService.UpsertRedirect': async ({ redirect }) => [
      redirect?.siteId || null,
      await siteOfRow(db, schema.redirect)(redirect?.id),
      await pageSite(redirect?.targetPageId),
    ],
    'RedirectService.DeleteRedirect': async ({ redirectId }) =>
      (await siteOfRow(db, schema.redirect)(redirectId)) ?? null,
    'RedirectService.TestUrl': requestSite,
    'BlockTypeService.ListBlockTypes': requestSite,
  };
}
