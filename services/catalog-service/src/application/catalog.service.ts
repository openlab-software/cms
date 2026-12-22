import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import {
  conflict, getRedis, GrpcStatus, grpcClient, invalid, isGrpcError, newId, notFound, toStruct, fromStruct,
} from '@cms/service-kit';
import { DB, schema, type CatalogDb } from '../infrastructure/db.js';

const { collection, item, dataSource, dataSourceParam } = schema;
export type CollectionRow = typeof collection.$inferSelect;
export type DataSourceRow = typeof dataSource.$inferSelect & { params: (typeof dataSourceParam.$inferSelect)[] };
export interface Filter { field: string; operator: string; value: unknown }
export interface ItemQuery { filters?: Filter[]; sort?: { field: string; descending?: boolean }[]; search?: string }

const sourceClient = () => grpcClient('cms.integration.v1.CollectionSourceService', 'INTEGRATION_GRPC_URL', 'localhost:50056');
const hash = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex');

/**
 * Coleções genéricas (tipos de conteúdo definidos em tempo de execução) e fontes de dados.
 * Coleções EXTERNAL leem a origem pelo integration-service (read-through com cache no Redis e
 * fallback para o último valor bom quando a origem cai).
 */
@Injectable()
export class CatalogService {
  private readonly log = new Logger(CatalogService.name);
  constructor(@Inject(DB) private readonly db: CatalogDb) {}

  /* ---------------- coleções ---------------- */

  async listCollections(siteId: string) {
    return this.db.select().from(collection).where(and(eq(collection.siteId, siteId), isNull(collection.deletedAt))).orderBy(asc(collection.name));
  }

  async getCollection(by: { id?: string; siteId?: string; code?: string }) {
    const where = by.id ? eq(collection.id, by.id) : and(eq(collection.siteId, by.siteId!), eq(collection.code, by.code!));
    const [c] = await this.db.select().from(collection).where(and(where, isNull(collection.deletedAt)));
    if (!c) throw notFound('Coleção');
    return c;
  }

  async createCollection(c: Partial<CollectionRow> & { siteId: string; code: string; name: string; itemSchema: unknown; sourceKind: CollectionRow['sourceKind'] }, actor?: string) {
    if (!/^[a-z][a-z0-9-]*$/.test(c.code)) throw invalid('Código da coleção: letras minúsculas, números e hífen');
    if (c.sourceKind !== 'INTERNAL' && (!c.connectionId || !c.externalEntity)) throw invalid('Coleções externas exigem conexão e entidade');
    const [dup] = await this.db.select({ id: collection.id }).from(collection)
      .where(and(eq(collection.siteId, c.siteId), eq(collection.code, c.code), isNull(collection.deletedAt)));
    if (dup) throw conflict(`Já existe a coleção ${c.code}`);
    const id = newId();
    await this.db.insert(collection).values({
      id, siteId: c.siteId, code: c.code, name: c.name, description: c.description ?? null, itemSchema: c.itemSchema,
      sourceKind: c.sourceKind, connectionId: c.connectionId || null, externalEntity: c.externalEntity || null,
      cacheTtlSeconds: c.cacheTtlSeconds || 300, detailRoutePattern: c.detailRoutePattern || null, moduleCode: c.moduleCode || null,
      createdBy: actor, updatedBy: actor,
    });
    return this.getCollection({ id });
  }

  async updateCollection(id: string, patch: Partial<CollectionRow>, actor?: string) {
    const { id: _ignore, siteId: _s, code: _c, ...rest } = patch;
    await this.db.update(collection).set({ ...rest, updatedAt: new Date(), updatedBy: actor, rowVersion: sql`${collection.rowVersion} + 1` })
      .where(eq(collection.id, id));
    return this.getCollection({ id });
  }

  async deleteCollection(id: string) {
    await this.db.transaction(async (tx) => {
      const ds = await tx.select({ id: dataSource.id }).from(dataSource).where(eq(dataSource.collectionId, id));
      for (const d of ds) await tx.delete(dataSource).where(eq(dataSource.id, d.id));
      await tx.update(collection).set({ deletedAt: new Date() }).where(eq(collection.id, id));
    });
  }

  /* ---------------- itens ---------------- */

  async queryItems(c: CollectionRow, q: ItemQuery, params: Record<string, string>, limit: number, cursor?: string) {
    if (c.sourceKind === 'INTERNAL') return this.queryInternal(c, q, limit, cursor);
    const res = await sourceClient().ListSourceItems({
      connectionId: c.connectionId, entity: c.externalEntity,
      query: toStruct({ filters: q.filters ?? [], params, search: q.search }),
      page: { limit, cursor: cursor ?? '' },
    }, { deadlineMs: 6000 });
    const items = (res.items ?? []).map(fromStruct);
    return { items, total: Number(res.pageInfo?.totalEstimate ?? items.length), nextCursor: res.pageInfo?.nextCursor || undefined };
  }

  async getItem(c: CollectionRow, key: { id?: string; slug?: string }) {
    if (c.sourceKind === 'INTERNAL') {
      const where = key.id ? eq(item.id, key.id) : eq(item.slug, key.slug ?? '');
      const [i] = await this.db.select().from(item).where(and(eq(item.collectionId, c.id), where, isNull(item.deletedAt)));
      return i ? { id: i.id, slug: i.slug, ...(i.data as object) } : null;
    }
    try {
      const res = await sourceClient().GetSourceItem({ connectionId: c.connectionId, entity: c.externalEntity, slug: key.slug ?? '', externalId: key.id ?? '' }, { deadlineMs: 6000 });
      return fromStruct(res.item);
    } catch (e) {
      if (isGrpcError(e) && e.code === GrpcStatus.NOT_FOUND) return null;
      throw e;
    }
  }

  async upsertInternalItem(c: CollectionRow, input: { id?: string; slug?: string; data: Record<string, unknown>; status?: string }, actor?: string) {
    if (c.sourceKind !== 'INTERNAL') throw invalid('Itens de coleções externas são lidos da origem');
    const id = input.id || newId();
    const values = { collectionId: c.id, siteId: c.siteId, slug: input.slug || null, data: input.data, status: (input.status || 'PUBLISHED') as 'PUBLISHED', updatedBy: actor };
    await this.db.insert(item).values({ id, ...values, createdBy: actor }).onConflictDoUpdate({ target: item.id, set: { ...values, updatedAt: new Date() } });
    return this.getItem(c, { id });
  }

  private async queryInternal(c: CollectionRow, q: ItemQuery, limit: number, cursor?: string) {
    const conds = [eq(item.collectionId, c.id), isNull(item.deletedAt), eq(item.status, 'PUBLISHED')];
    for (const f of q.filters ?? []) {
      if (f.value == null || f.value === '') continue;
      if (f.field === 'slug') conds.push(eq(item.slug, String(f.value)));
      else if (f.operator === 'eq') conds.push(sql`${item.data} ->> ${f.field} = ${String(f.value)}`);
      else if (f.operator === 'contains') conds.push(sql`${item.data} ->> ${f.field} ilike ${'%' + String(f.value) + '%'}`);
    }
    if (q.search) conds.push(sql`${item.data}::text ilike ${'%' + q.search + '%'}`);
    const offset = Math.max(0, Number.parseInt(cursor || '0', 10) || 0);
    const rows = await this.db.select().from(item).where(and(...conds)).orderBy(asc(item.sortKey), asc(item.createdAt)).limit(limit + 1).offset(offset);
    const [{ total }] = await this.db.select({ total: sql<number>`count(*)::int` }).from(item).where(and(...conds));
    return {
      items: rows.slice(0, limit).map((i) => ({ id: i.id, slug: i.slug, ...(i.data as object) })),
      total, nextCursor: rows.length > limit ? String(offset + limit) : undefined,
    };
  }

  /* ---------------- fontes de dados ---------------- */

  async listDataSources(siteId: string, collectionId?: string) {
    const conds = [eq(dataSource.siteId, siteId)];
    if (collectionId) conds.push(eq(dataSource.collectionId, collectionId));
    const rows = await this.db.select().from(dataSource).where(and(...conds));
    return Promise.all(rows.map((r) => this.withParams(r)));
  }

  async getDataSource(id: string): Promise<DataSourceRow> {
    const [d] = await this.db.select().from(dataSource).where(eq(dataSource.id, id));
    if (!d) throw notFound('Fonte de dados');
    return this.withParams(d);
  }

  private async withParams(d: typeof dataSource.$inferSelect): Promise<DataSourceRow> {
    return { ...d, params: await this.db.select().from(dataSourceParam).where(eq(dataSourceParam.dataSourceId, d.id)) };
  }

  async upsertDataSource(input: {
    id?: string; siteId: string; name: string; collectionId: string; kind: DataSourceRow['kind']; query: ItemQuery & { limit?: number };
    resultShape: DataSourceRow['resultShape']; cacheTtlSeconds?: number | null; timeoutMs?: number; onError?: DataSourceRow['onError'];
    params: { name: string; source: string; sourceKey?: string; defaultValue?: string; sampleValue?: string }[];
  }, actor?: string) {
    await this.getCollection({ id: input.collectionId });
    const id = input.id || newId();
    const values = {
      siteId: input.siteId, name: input.name, collectionId: input.collectionId, kind: input.kind, query: input.query,
      resultShape: input.resultShape || 'LIST', cacheTtlSeconds: input.cacheTtlSeconds || null, timeoutMs: input.timeoutMs || 2000,
      onError: input.onError || 'STALE', updatedBy: actor, updatedAt: new Date(),
    } as const;
    await this.db.transaction(async (tx) => {
      await tx.insert(dataSource).values({ id, ...values, createdBy: actor }).onConflictDoUpdate({ target: dataSource.id, set: values });
      await tx.delete(dataSourceParam).where(eq(dataSourceParam.dataSourceId, id));
      if (input.params.length) {
        await tx.insert(dataSourceParam).values(input.params.map((p) => ({
          dataSourceId: id, name: p.name, source: p.source as 'FIXED', sourceKey: p.sourceKey || null,
          defaultValue: p.defaultValue || null, sampleValue: p.sampleValue || null,
        })));
      }
    });
    return this.getDataSource(id);
  }

  async deleteDataSource(id: string) {
    await this.db.delete(dataSource).where(eq(dataSource.id, id));
  }

  /**
   * Resolve uma fonte para renderização. Parâmetros chegam como "route.<nome>", "query.<nome>" ou "<nome>".
   * Resultado LIST: { items, total, nextCursor, detailBasePath }; SINGLE: { item }; erro com HIDE: { hidden: true }.
   */
  async resolve(id: string, input: { locale?: string; params: Record<string, string>; limit?: number; cursor?: string; useSample?: boolean }) {
    const ds = await this.getDataSource(id);
    const c = await this.getCollection({ id: ds.collectionId });
    const eff: Record<string, string> = {};
    for (const p of ds.params) {
      const key = p.sourceKey || p.name;
      const v = input.useSample ? p.sampleValue
        : p.source === 'ROUTE_PARAM' ? input.params[`route.${key}`]
          : p.source === 'QUERY_STRING' ? input.params[`query.${key}`]
            : p.source === 'FIXED' ? p.defaultValue : undefined;
      const val = v ?? input.params[p.name] ?? p.defaultValue ?? undefined;
      if (val != null && val !== '') eff[p.name] = val;
    }
    const q = ds.query as ItemQuery & { limit?: number };
    const filters = (q.filters ?? []).map((f) => ({
      ...f, value: typeof f.value === 'string' ? f.value.replace(/\{\{\s*param\.([a-zA-Z0-9_]+)\s*\}\}/g, (_, n: string) => eff[n] ?? '') : f.value,
    })).filter((f) => f.value !== '' && f.value != null);
    const limit = Math.max(1, Math.min(100, input.limit || q.limit || 12));
    const ttl = ds.cacheTtlSeconds ?? c.cacheTtlSeconds;
    const key = `catalog:ds:${ds.id}:${ds.rowVersion}:${hash({ eff, filters, limit, cursor: input.cursor, locale: input.locale })}`;
    const redis = getRedis();

    const compute = async () => {
      if (ds.resultShape === 'SINGLE') {
        const slug = filters.find((f) => f.field === 'slug' && f.operator === 'eq')?.value;
        const idf = filters.find((f) => f.field === 'id' && f.operator === 'eq')?.value;
        if (slug != null || idf != null) return { item: await this.getItem(c, { slug: slug as string | undefined, id: idf as string | undefined }) };
        const r = await this.queryItems(c, { ...q, filters }, eff, 1);
        return { item: r.items[0] ?? null };
      }
      const r = await this.queryItems(c, { ...q, filters }, eff, limit, input.cursor);
      const detailBasePath = c.detailRoutePattern ? c.detailRoutePattern.replace(/\/:[^/]+$/, '') : undefined;
      return { ...r, detailBasePath };
    };

    if (redis && ttl > 0) {
      try {
        const hit = await redis.get(key);
        if (hit) return { result: JSON.parse(hit) as unknown, fromCache: true, stale: false };
      } catch { /* sem cache */ }
    }
    try {
      const result = await Promise.race([
        compute(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Tempo esgotado resolvendo a fonte')), Math.max(ds.timeoutMs, 6500))),
      ]);
      if (redis && ttl > 0) {
        const json = JSON.stringify(result);
        redis.multi().set(key, json, 'EX', ttl).set(`stale:${key}`, json, 'EX', ttl + c.staleWhileRevalidateSeconds).exec().catch(() => undefined);
      }
      return { result, fromCache: false, stale: false };
    } catch (e) {
      this.log.warn(`Fonte ${ds.name}: ${(e as Error).message}`);
      if (ds.onError === 'STALE' && redis) {
        const old = await redis.get(`stale:${key}`).catch(() => null);
        if (old) return { result: JSON.parse(old) as unknown, fromCache: true, stale: true };
      }
      if (ds.onError === 'HIDE' || ds.onError === 'STALE') return { result: { hidden: true, error: true }, fromCache: false, stale: false };
      return { result: ds.resultShape === 'SINGLE' ? { item: null, error: true } : { items: [], total: 0, error: true }, fromCache: false, stale: false };
    }
  }
}
