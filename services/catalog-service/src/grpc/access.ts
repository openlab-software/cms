import { requestSite, siteOfRow, type AccessRules } from '@cms/service-kit';
import { schema, type CatalogDb } from '#infrastructure/db.js';

export function catalogAccess(db: CatalogDb): AccessRules {
  const collectionSite = siteOfRow(db, schema.collection);
  const dataSourceSite = siteOfRow(db, schema.dataSource);
  return {
    'CollectionService.ListCollections': requestSite,
    'CollectionService.GetCollection': async ({ collectionId }) =>
      (await collectionSite(collectionId)) ?? null,
    'ItemService.QueryItems': requestSite,
    'DataSourceService.ListDataSources': async ({ siteId, collectionId }) => [
      siteId || null,
      await collectionSite(collectionId),
    ],
    'DataSourceService.ResolveDataSource': async ({ dataSourceId }) =>
      (await dataSourceSite(dataSourceId)) ?? null,
  };
}
