import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { fromStruct, fromValue, invalid, notFound, toJsonBytes, toStruct, toValue } from '@cms/service-kit';
import { CatalogService, type CollectionRow, type DataSourceRow, type ItemQuery } from '../application/catalog.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (a?: { id?: string; displayName?: string }) => a?.displayName || a?.id || undefined;

const collMsg = (c: CollectionRow) => ({
  id: c.id, siteId: c.siteId, code: c.code, name: c.name, description: c.description ?? '', itemSchema: toStruct(c.itemSchema as Record<string, unknown>),
  schemaVersion: c.schemaVersion, sourceKind: c.sourceKind, connectionId: c.connectionId ?? '', externalEntity: c.externalEntity ?? '',
  cacheTtlSeconds: c.cacheTtlSeconds, detailRoutePattern: c.detailRoutePattern ?? '', pluginId: c.moduleCode ?? '', rowVersion: c.rowVersion,
});
const queryMsg = (q: ItemQuery) => ({
  filters: (q.filters ?? []).map((f) => ({ field: f.field, operator: f.operator, value: toValue(f.value) })),
  sort: q.sort ?? [], search: q.search ?? '', fields: [],
});
const queryFrom = (q: any): ItemQuery => ({
  filters: (q?.filters ?? []).map((f: any) => ({ field: f.field, operator: f.operator || 'eq', value: fromValue(f.value) })),
  sort: (q?.sort ?? []).map((s: any) => ({ field: s.field, descending: !!s.descending })),
  search: q?.search || undefined,
});
const dsMsg = (d: DataSourceRow) => ({
  id: d.id, siteId: d.siteId, name: d.name, collectionId: d.collectionId, kind: d.kind, query: queryMsg(d.query as ItemQuery),
  manualItemIds: [], resultShape: d.resultShape, limit: (d.query as { limit?: number }).limit ?? 0, cacheTtlSeconds: d.cacheTtlSeconds ?? 0,
  timeoutMs: d.timeoutMs, onError: d.onError, rowVersion: d.rowVersion,
  params: d.params.map((p) => ({ name: p.name, source: p.source, sourceKey: p.sourceKey ?? '', defaultValue: p.defaultValue ?? '', sampleValue: p.sampleValue ?? '' })),
});

@Controller()
export class CollectionGrpcController {
  constructor(private readonly svc: CatalogService) {}
  @GrpcMethod('CollectionService', 'ListCollections')
  async list(r: { siteId: string }) {
    const rows = await this.svc.listCollections(r.siteId);
    return { collections: rows.map(collMsg), pageInfo: { nextCursor: '', totalEstimate: String(rows.length) } };
  }
  @GrpcMethod('CollectionService', 'GetCollection')
  async get(r: { collectionId?: string; siteId?: string; code?: string }) {
    return { collection: collMsg(await this.svc.getCollection({ id: r.collectionId || undefined, siteId: r.siteId, code: r.code })) };
  }
  @GrpcMethod('CollectionService', 'CreateCollection')
  async create(r: { collection: any; actor?: any }) {
    const c = r.collection;
    const saved = await this.svc.createCollection({
      siteId: c.siteId, code: c.code, name: c.name, description: c.description, itemSchema: fromStruct(c.itemSchema),
      sourceKind: c.sourceKind, connectionId: c.connectionId, externalEntity: c.externalEntity, cacheTtlSeconds: c.cacheTtlSeconds,
      detailRoutePattern: c.detailRoutePattern, moduleCode: c.pluginId,
    }, actorOf(r.actor));
    return { collection: collMsg(saved) };
  }
  @GrpcMethod('CollectionService', 'UpdateCollection')
  async update(r: { collection: any; actor?: any }) {
    const c = r.collection;
    if (!c?.id) throw invalid('id obrigatório');
    const saved = await this.svc.updateCollection(c.id, {
      name: c.name || undefined, description: c.description || undefined, itemSchema: c.itemSchema ? fromStruct(c.itemSchema) : undefined,
      cacheTtlSeconds: c.cacheTtlSeconds || undefined, detailRoutePattern: c.detailRoutePattern || undefined,
      connectionId: c.connectionId || undefined, externalEntity: c.externalEntity || undefined,
    }, actorOf(r.actor));
    return { collection: collMsg(saved) };
  }
  @GrpcMethod('CollectionService', 'DeleteCollection')
  async remove(r: { collectionId: string }) { await this.svc.deleteCollection(r.collectionId); return {}; }
}

@Controller()
export class ItemGrpcController {
  constructor(private readonly svc: CatalogService) {}
  private itemMsg(c: CollectionRow, i: Record<string, unknown>) {
    return { id: String(i.id ?? ''), collectionId: c.id, slug: String(i.slug ?? ''), data: toStruct(i), status: 'PUBLISHED', rowVersion: 0 };
  }
  @GrpcMethod('ItemService', 'QueryItems')
  async query(r: { siteId: string; collectionCode: string; query?: any; page?: { limit?: number; cursor?: string } }) {
    const c = await this.svc.getCollection({ siteId: r.siteId, code: r.collectionCode });
    const res = await this.svc.queryItems(c, queryFrom(r.query), {}, r.page?.limit || 20, r.page?.cursor || undefined);
    return {
      items: res.items.map((i: unknown) => this.itemMsg(c, i as Record<string, unknown>)),
      pageInfo: { nextCursor: res.nextCursor ?? '', totalEstimate: String(res.total ?? res.items.length) }, fromCache: false, stale: false,
    };
  }
  @GrpcMethod('ItemService', 'GetItem')
  async get(r: { siteId: string; collectionCode: string; itemId?: string; slug?: string }) {
    const c = await this.svc.getCollection({ siteId: r.siteId, code: r.collectionCode });
    const i = await this.svc.getItem(c, { id: r.itemId || undefined, slug: r.slug || undefined });
    if (!i) throw notFound('Item');
    return { item: this.itemMsg(c, i as Record<string, unknown>) };
  }
  @GrpcMethod('ItemService', 'UpsertItem')
  async upsert(r: { item: any; collectionCode?: string; siteId?: string; actor?: any }) {
    const c = await this.svc.getCollection({ id: r.item?.collectionId });
    const i = await this.svc.upsertInternalItem(c, { id: r.item.id, slug: r.item.slug, data: fromStruct(r.item.data), status: r.item.status }, actorOf(r.actor));
    return { item: this.itemMsg(c, (i ?? {}) as Record<string, unknown>) };
  }
}

@Controller()
export class DataSourceGrpcController {
  constructor(private readonly svc: CatalogService) {}
  @GrpcMethod('DataSourceService', 'ListDataSources')
  async list(r: { siteId: string; collectionId?: string }) {
    return { dataSources: (await this.svc.listDataSources(r.siteId, r.collectionId || undefined)).map(dsMsg) };
  }
  @GrpcMethod('DataSourceService', 'GetDataSource')
  async get(r: { dataSourceId: string }) { return { dataSource: dsMsg(await this.svc.getDataSource(r.dataSourceId)) }; }
  @GrpcMethod('DataSourceService', 'UpsertDataSource')
  async upsert(r: { dataSource: any; actor?: any }) {
    const d = r.dataSource;
    const saved = await this.svc.upsertDataSource({
      id: d.id || undefined, siteId: d.siteId, name: d.name, collectionId: d.collectionId, kind: d.kind,
      query: { ...queryFrom(d.query), limit: d.limit || undefined }, resultShape: d.resultShape, cacheTtlSeconds: d.cacheTtlSeconds || null,
      timeoutMs: d.timeoutMs || undefined, onError: d.onError || undefined, params: d.params ?? [],
    }, actorOf(r.actor));
    return { dataSource: dsMsg(saved) };
  }
  @GrpcMethod('DataSourceService', 'DeleteDataSource')
  async remove(r: { dataSourceId: string }) { await this.svc.deleteDataSource(r.dataSourceId); return {}; }
  @GrpcMethod('DataSourceService', 'ResolveDataSource')
  async resolve(r: { dataSourceId: string; locale?: string; params?: Record<string, string>; page?: { limit?: number; cursor?: string }; useSampleParams?: boolean }) {
    const res = await this.svc.resolve(r.dataSourceId, {
      locale: r.locale, params: r.params ?? {}, limit: r.page?.limit || undefined, cursor: r.page?.cursor || undefined, useSample: r.useSampleParams,
    });
    return { resultJson: toJsonBytes(res.result), fromCache: res.fromCache, stale: res.stale };
  }
}
