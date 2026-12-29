import { requestSite, siteOfRow, type AccessRules } from '@cms/service-kit';
import { schema, type MediaDb } from '#infrastructure/db.js';

export function mediaAccess(db: MediaDb): AccessRules {
  const byAsset = async ({ assetId }: { assetId: string }) =>
    (await siteOfRow(db, schema.asset)(assetId)) ?? null;
  return {
    'AssetService.CreateUpload': async ({ siteId, folderId }) => [
      siteId || null,
      await siteOfRow(db, schema.folder)(folderId),
    ],
    'AssetService.CompleteUpload': byAsset,
    'AssetService.ListAssets': requestSite,
    'AssetService.DeleteAsset': byAsset,
  };
}
