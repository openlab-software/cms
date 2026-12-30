import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  fromStruct,
  fromValue,
  invalid,
  notFound,
  toJsonBytes,
  toStruct,
  toValue,
} from '@cms/service-kit';
import {
  CatalogService,
  type CollectionRow,
  type DataSourceRow,
  type ItemQuery,
} from '#application/catalog.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (actor?: { id?: string; displayName?: string }) =>
  actor?.id || actor?.displayName || undefined;

const collectionMessage = (collectionRow: CollectionRow) => ({
  id: collectionRow.id,
  siteId: collectionRow.siteId,
  code: collectionRow.code,
  name: collectionRow.name,
  description: collectionRow.description ?? '',
  itemSchema: toStruct(collectionRow.itemSchema as Record<string, unknown>),
  schemaVersion: collectionRow.schemaVersion,
  sourceKind: collectionRow.sourceKind,
  connectionId: collectionRow.connectionId ?? '',
  externalEntity: collectionRow.externalEntity ?? '',
  cacheTtlSeconds: collectionRow.cacheTtlSeconds,
  detailRoutePattern: collectionRow.detailRoutePattern ?? '',
  pluginId: collectionRow.moduleCode ?? '',
  rowVersion: collectionRow.rowVersion,
});
const queryMessage = (query: ItemQuery) => ({
  filters: (query.filters ?? []).map((filter) => ({
    field: filter.field,
    operator: filter.operator,
    value: toValue(filter.value),
  })),
  sort: query.sort ?? [],
  search: query.search ?? '',
  fields: [],
});
const queryFrom = (query: any): ItemQuery => ({
  filters: (query?.filters ?? []).map((filter: any) => ({
    field: filter.field,
    operator: filter.operator || 'eq',
    value: fromValue(filter.value),
  })),
  sort: (query?.sort ?? []).map((sort: any) => ({
    field: sort.field,
    descending: !!sort.descending,
  })),
  search: query?.search || undefined,
});
const dataSourceMessage = (source: DataSourceRow) => ({
  id: source.id,
  siteId: source.siteId,
  name: source.name,
  collectionId: source.collectionId,
  kind: source.kind,
  query: queryMessage(source.query as ItemQuery),
  manualItemIds: [],
  resultShape: source.resultShape,
  limit: (source.query as { limit?: number }).limit ?? 0,
  cacheTtlSeconds: source.cacheTtlSeconds ?? 0,
  timeoutMs: source.timeoutMs,
  onError: source.onError,
  rowVersion: source.rowVersion,
  params: source.params.map((param) => ({
    name: param.name,
    source: param.source,
    sourceKey: param.sourceKey ?? '',
    defaultValue: param.defaultValue ?? '',
    sampleValue: param.sampleValue ?? '',
  })),
});

@Controller()
export class CollectionGrpcController {
  constructor(private readonly service: CatalogService) {}
  @GrpcMethod('CollectionService', 'ListCollections')
  async list(request: { siteId: string }) {
    const rows = await this.service.listCollections(request.siteId);
    return {
      collections: rows.map(collectionMessage),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
  @GrpcMethod('CollectionService', 'GetCollection')
  async get(request: { collectionId?: string; siteId?: string; code?: string }) {
    return {
      collection: collectionMessage(
        await this.service.getCollection({
          id: request.collectionId || undefined,
          siteId: request.siteId,
          code: request.code,
        }),
      ),
    };
  }
  @GrpcMethod('CollectionService', 'CreateCollection')
  async create(request: { collection: any; actor?: any }) {
    const collectionRow = request.collection;
    const saved = await this.service.createCollection(
      {
        siteId: collectionRow.siteId,
        code: collectionRow.code,
        name: collectionRow.name,
        description: collectionRow.description,
        itemSchema: fromStruct(collectionRow.itemSchema),
        sourceKind: collectionRow.sourceKind,
        connectionId: collectionRow.connectionId,
        externalEntity: collectionRow.externalEntity,
        cacheTtlSeconds: collectionRow.cacheTtlSeconds,
        detailRoutePattern: collectionRow.detailRoutePattern,
        moduleCode: collectionRow.pluginId,
      },
      actorOf(request.actor),
    );
    return { collection: collectionMessage(saved) };
  }
  @GrpcMethod('CollectionService', 'UpdateCollection')
  async update(request: { collection: any; actor?: any }) {
    const collectionRow = request.collection;
    if (!collectionRow?.id) throw invalid('id obrigatório');
    const saved = await this.service.updateCollection(
      collectionRow.id,
      {
        name: collectionRow.name || undefined,
        description: collectionRow.description || undefined,
        itemSchema: collectionRow.itemSchema
          ? fromStruct(collectionRow.itemSchema)
          : undefined,
        cacheTtlSeconds: collectionRow.cacheTtlSeconds || undefined,
        detailRoutePattern: collectionRow.detailRoutePattern || undefined,
        connectionId: collectionRow.connectionId || undefined,
        externalEntity: collectionRow.externalEntity || undefined,
      },
      actorOf(request.actor),
    );
    return { collection: collectionMessage(saved) };
  }
  @GrpcMethod('CollectionService', 'DeleteCollection')
  async remove(request: { collectionId: string }) {
    await this.service.deleteCollection(request.collectionId);
    return {};
  }
}

@Controller()
export class ItemGrpcController {
  constructor(private readonly service: CatalogService) {}
  private itemMessage(collectionRow: CollectionRow, itemRow: Record<string, unknown>) {
    return {
      id: String(itemRow.id ?? ''),
      collectionId: collectionRow.id,
      slug: String(itemRow.slug ?? ''),
      data: toStruct(itemRow),
      status:
        collectionRow.sourceKind === 'INTERNAL' ? String(itemRow.status) : 'PUBLISHED',
      rowVersion: 0,
    };
  }
  @GrpcMethod('ItemService', 'QueryItems')
  async query(request: {
    siteId: string;
    collectionCode: string;
    query?: any;
    page?: { limit?: number; cursor?: string };
    includeDrafts?: boolean;
  }) {
    const collectionRow = await this.service.getCollection({
      siteId: request.siteId,
      code: request.collectionCode,
    });
    const result = await this.service.queryItems(
      collectionRow,
      { ...queryFrom(request.query), includeDrafts: request.includeDrafts },
      {},
      request.page?.limit || 20,
      request.page?.cursor || undefined,
    );
    return {
      items: result.items.map((itemRow: unknown) =>
        this.itemMessage(collectionRow, itemRow as Record<string, unknown>),
      ),
      pageInfo: {
        nextCursor: result.nextCursor ?? '',
        totalEstimate: String(result.total ?? result.items.length),
      },
      fromCache: false,
      stale: false,
    };
  }
  @GrpcMethod('ItemService', 'GetItem')
  async get(request: {
    siteId: string;
    collectionCode: string;
    itemId?: string;
    slug?: string;
    includeDrafts?: boolean;
  }) {
    const collectionRow = await this.service.getCollection({
      siteId: request.siteId,
      code: request.collectionCode,
    });
    const itemRow = await this.service.getItem(collectionRow, {
      id: request.itemId || undefined,
      slug: request.slug || undefined,
      includeDrafts: request.includeDrafts,
    });
    if (!itemRow) throw notFound('Item');
    return { item: this.itemMessage(collectionRow, itemRow as Record<string, unknown>) };
  }
  @GrpcMethod('ItemService', 'UpsertItem')
  async upsert(request: {
    item: any;
    collectionCode?: string;
    siteId?: string;
    actor?: any;
  }) {
    const collectionRow = await this.service.getCollection({
      id: request.item?.collectionId,
    });
    const itemRow = await this.service.upsertInternalItem(
      collectionRow,
      {
        id: request.item.id,
        slug: request.item.slug,
        data: fromStruct(request.item.data),
        status: request.item.status,
      },
      actorOf(request.actor),
    );
    return {
      item: this.itemMessage(collectionRow, (itemRow ?? {}) as Record<string, unknown>),
    };
  }
  @GrpcMethod('ItemService', 'DeleteItem')
  async remove(request: { itemId: string; actor?: any }) {
    await this.service.deleteItem(request.itemId, actorOf(request.actor));
    return {};
  }
}

@Controller()
export class DataSourceGrpcController {
  constructor(private readonly service: CatalogService) {}
  @GrpcMethod('DataSourceService', 'ListDataSources')
  async list(request: { siteId: string; collectionId?: string }) {
    return {
      dataSources: (
        await this.service.listDataSources(
          request.siteId,
          request.collectionId || undefined,
        )
      ).map(dataSourceMessage),
    };
  }
  @GrpcMethod('DataSourceService', 'GetDataSource')
  async get(request: { dataSourceId: string }) {
    return {
      dataSource: dataSourceMessage(
        await this.service.getDataSource(request.dataSourceId),
      ),
    };
  }
  @GrpcMethod('DataSourceService', 'UpsertDataSource')
  async upsert(request: { dataSource: any; actor?: any }) {
    const source = request.dataSource;
    const saved = await this.service.upsertDataSource(
      {
        id: source.id || undefined,
        siteId: source.siteId,
        name: source.name,
        collectionId: source.collectionId,
        kind: source.kind,
        query: { ...queryFrom(source.query), limit: source.limit || undefined },
        resultShape: source.resultShape,
        cacheTtlSeconds: source.cacheTtlSeconds || null,
        timeoutMs: source.timeoutMs || undefined,
        onError: source.onError || undefined,
        params: source.params ?? [],
      },
      actorOf(request.actor),
    );
    return { dataSource: dataSourceMessage(saved) };
  }
  @GrpcMethod('DataSourceService', 'DeleteDataSource')
  async remove(request: { dataSourceId: string }) {
    await this.service.deleteDataSource(request.dataSourceId);
    return {};
  }
  @GrpcMethod('DataSourceService', 'ResolveDataSource')
  async resolve(request: {
    dataSourceId: string;
    locale?: string;
    params?: Record<string, string>;
    page?: { limit?: number; cursor?: string };
    useSampleParams?: boolean;
  }) {
    const result = await this.service.resolve(request.dataSourceId, {
      locale: request.locale,
      params: request.params ?? {},
      limit: request.page?.limit || undefined,
      cursor: request.page?.cursor || undefined,
      useSample: request.useSampleParams,
    });
    return {
      resultJson: toJsonBytes(result.result),
      fromCache: result.fromCache,
      stale: result.stale,
    };
  }
}
