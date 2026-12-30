import { requestSite, siteOfRow, type AccessRules } from '@cms/service-kit';
import { schema, type CatalogDb } from '#infrastructure/db.js';

export function catalogAccess(db: CatalogDb): AccessRules {
  const collectionSite = siteOfRow(db, schema.collection);
  const itemSite = siteOfRow(db, schema.item);
  const dataSourceSite = siteOfRow(db, schema.dataSource);
  return {
    'CollectionService.ListCollections': requestSite,
    'CollectionService.GetCollection': async ({ collectionId }) =>
      (await collectionSite(collectionId)) ?? null,
    'ItemService.QueryItems': requestSite,
    'ItemService.GetItem': requestSite,
    'ItemService.UpsertItem': async ({ item }) =>
      (await collectionSite(item?.collectionId)) ?? null,
    'ItemService.DeleteItem': async ({ itemId }) => (await itemSite(itemId)) ?? null,
    'DataSourceService.ListDataSources': async ({ siteId, collectionId }) => [
      siteId || null,
      await collectionSite(collectionId),
    ],
    'DataSourceService.ResolveDataSource': async ({ dataSourceId }) =>
      (await dataSourceSite(dataSourceId)) ?? null,
  };
}
