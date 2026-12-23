import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import {
  conflict,
  getRedis,
  GrpcStatus,
  grpcClient,
  invalid,
  isGrpcError,
  newId,
  notFound,
  toStruct,
  fromStruct,
} from '@cms/service-kit';
import { DB, schema, type CatalogDb } from '#infrastructure/db.js';

const { collection, item, dataSource, dataSourceParam } = schema;
export type CollectionRow = typeof collection.$inferSelect;
export type DataSourceRow = typeof dataSource.$inferSelect & {
  params: (typeof dataSourceParam.$inferSelect)[];
};
export interface Filter {
  field: string;
  operator: string;
  value: unknown;
}
export interface ItemQuery {
  filters?: Filter[];
  sort?: { field: string; descending?: boolean }[];
  search?: string;
}

const sourceClient = () =>
  grpcClient(
    'cms.integration.v1.CollectionSourceService',
    'INTEGRATION_GRPC_URL',
    'localhost:50056',
  );
const hash = (value: unknown) =>
  createHash('sha1').update(JSON.stringify(value)).digest('hex');

/**
 * Coleções genéricas (tipos de conteúdo definidos em tempo de execução) e fontes de
 * dados.
 * Coleções EXTERNAL leem a origem pelo integration-service (read-through com cache no
 * Redis e fallback para o último valor bom quando a origem cai).
 */
@Injectable()
export class CatalogService {
  private readonly log = new Logger(CatalogService.name);
  constructor(@Inject(DB) private readonly db: CatalogDb) {}

  /* ---------------- coleções ---------------- */

  async listCollections(siteId: string) {
    return this.db
      .select()
      .from(collection)
      .where(and(eq(collection.siteId, siteId), isNull(collection.deletedAt)))
      .orderBy(asc(collection.name));
  }

  async getCollection(by: { id?: string; siteId?: string; code?: string }) {
    const where = by.id
      ? eq(collection.id, by.id)
      : and(eq(collection.siteId, by.siteId!), eq(collection.code, by.code!));
    const [collectionRow] = await this.db
      .select()
      .from(collection)
      .where(and(where, isNull(collection.deletedAt)));
    if (!collectionRow) throw notFound('Coleção');
    return collectionRow;
  }

  async createCollection(
    collectionRow: Partial<CollectionRow> & {
      siteId: string;
      code: string;
      name: string;
      itemSchema: unknown;
      sourceKind: CollectionRow['sourceKind'];
    },
    actor?: string,
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(collectionRow.code))
      throw invalid('Código da coleção: letras minúsculas, números e hífen');
    if (
      collectionRow.sourceKind !== 'INTERNAL' &&
      (!collectionRow.connectionId || !collectionRow.externalEntity)
    )
      throw invalid('Coleções externas exigem conexão e entidade');
    const [duplicate] = await this.db
      .select({ id: collection.id })
      .from(collection)
      .where(
        and(
          eq(collection.siteId, collectionRow.siteId),
          eq(collection.code, collectionRow.code),
          isNull(collection.deletedAt),
        ),
      );
    if (duplicate) throw conflict(`Já existe a coleção ${collectionRow.code}`);
    const id = newId();
    await this.db.insert(collection).values({
      id,
      siteId: collectionRow.siteId,
      code: collectionRow.code,
      name: collectionRow.name,
      description: collectionRow.description ?? null,
      itemSchema: collectionRow.itemSchema,
      sourceKind: collectionRow.sourceKind,
      connectionId: collectionRow.connectionId || null,
      externalEntity: collectionRow.externalEntity || null,
      cacheTtlSeconds: collectionRow.cacheTtlSeconds || 300,
      detailRoutePattern: collectionRow.detailRoutePattern || null,
      moduleCode: collectionRow.moduleCode || null,
      createdBy: actor,
      updatedBy: actor,
    });
    return this.getCollection({ id });
  }

  async updateCollection(id: string, patch: Partial<CollectionRow>, actor?: string) {
    const { id: _ignore, siteId: _siteId, code: _code, ...rest } = patch;
    await this.db
      .update(collection)
      .set({
        ...rest,
        updatedAt: new Date(),
        updatedBy: actor,
        rowVersion: sql`${collection.rowVersion} + 1`,
      })
      .where(eq(collection.id, id));
    return this.getCollection({ id });
  }

  async deleteCollection(id: string) {
    await this.db.transaction(async (transaction) => {
      const linkedSources = await transaction
        .select({ id: dataSource.id })
        .from(dataSource)
        .where(eq(dataSource.collectionId, id));
      for (const source of linkedSources)
        await transaction.delete(dataSource).where(eq(dataSource.id, source.id));
      await transaction
        .update(collection)
        .set({ deletedAt: new Date() })
        .where(eq(collection.id, id));
    });
  }

  /* ---------------- itens ---------------- */

  async queryItems(
    collectionRow: CollectionRow,
    query: ItemQuery,
    params: Record<string, string>,
    limit: number,
    cursor?: string,
  ) {
    if (collectionRow.sourceKind === 'INTERNAL')
      return this.queryInternal(collectionRow, query, limit, cursor);
    const result = await sourceClient().ListSourceItems(
      {
        connectionId: collectionRow.connectionId,
        entity: collectionRow.externalEntity,
        query: toStruct({ filters: query.filters ?? [], params, search: query.search }),
        page: { limit, cursor: cursor ?? '' },
      },
      { deadlineMs: 6000 },
    );
    const items = (result.items ?? []).map(fromStruct);
    return {
      items,
      total: Number(result.pageInfo?.totalEstimate ?? items.length),
      nextCursor: result.pageInfo?.nextCursor || undefined,
    };
  }

  async getItem(collectionRow: CollectionRow, key: { id?: string; slug?: string }) {
    if (collectionRow.sourceKind === 'INTERNAL') {
      const where = key.id ? eq(item.id, key.id) : eq(item.slug, key.slug ?? '');
      const [itemRow] = await this.db
        .select()
        .from(item)
        .where(
          and(eq(item.collectionId, collectionRow.id), where, isNull(item.deletedAt)),
        );
      return itemRow
        ? { id: itemRow.id, slug: itemRow.slug, ...(itemRow.data as object) }
        : null;
    }
    try {
      const result = await sourceClient().GetSourceItem(
        {
          connectionId: collectionRow.connectionId,
          entity: collectionRow.externalEntity,
          slug: key.slug ?? '',
          externalId: key.id ?? '',
        },
        { deadlineMs: 6000 },
      );
      return fromStruct(result.item);
    } catch (error) {
      if (isGrpcError(error) && error.code === GrpcStatus.NOT_FOUND) return null;
      throw error;
    }
  }

  async upsertInternalItem(
    collectionRow: CollectionRow,
    input: { id?: string; slug?: string; data: Record<string, unknown>; status?: string },
    actor?: string,
  ) {
    if (collectionRow.sourceKind !== 'INTERNAL')
      throw invalid('Itens de coleções externas são lidos da origem');
    const id = input.id || newId();
    const values = {
      collectionId: collectionRow.id,
      siteId: collectionRow.siteId,
      slug: input.slug || null,
      data: input.data,
      status: (input.status || 'PUBLISHED') as 'PUBLISHED',
      updatedBy: actor,
    };
    await this.db
      .insert(item)
      .values({ id, ...values, createdBy: actor })
      .onConflictDoUpdate({ target: item.id, set: { ...values, updatedAt: new Date() } });
    return this.getItem(collectionRow, { id });
  }

  private async queryInternal(
    collectionRow: CollectionRow,
    query: ItemQuery,
    limit: number,
    cursor?: string,
  ) {
    const conditions = [
      eq(item.collectionId, collectionRow.id),
      isNull(item.deletedAt),
      eq(item.status, 'PUBLISHED'),
    ];
    for (const filter of query.filters ?? []) {
      if (filter.value == null || filter.value === '') continue;
      if (filter.field === 'slug') conditions.push(eq(item.slug, String(filter.value)));
      else if (filter.operator === 'eq')
        conditions.push(sql`${item.data} ->> ${filter.field} = ${String(filter.value)}`);
      else if (filter.operator === 'contains')
        conditions.push(
          sql`${item.data} ->> ${filter.field} ilike ${'%' + String(filter.value) + '%'}`,
        );
    }
    if (query.search)
      conditions.push(sql`${item.data}::text ilike ${'%' + query.search + '%'}`);
    const offset = Math.max(0, Number.parseInt(cursor || '0', 10) || 0);
    const rows = await this.db
      .select()
      .from(item)
      .where(and(...conditions))
      .orderBy(asc(item.sortKey), asc(item.createdAt))
      .limit(limit + 1)
      .offset(offset);
    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(item)
      .where(and(...conditions));
    return {
      items: rows.slice(0, limit).map((itemRow) => ({
        id: itemRow.id,
        slug: itemRow.slug,
        ...(itemRow.data as object),
      })),
      total,
      nextCursor: rows.length > limit ? String(offset + limit) : undefined,
    };
  }

  /* ---------------- fontes de dados ---------------- */

  async listDataSources(siteId: string, collectionId?: string) {
    const conditions = [eq(dataSource.siteId, siteId)];
    if (collectionId) conditions.push(eq(dataSource.collectionId, collectionId));
    const rows = await this.db
      .select()
      .from(dataSource)
      .where(and(...conditions));
    return Promise.all(rows.map((row) => this.withParams(row)));
  }

  async getDataSource(id: string): Promise<DataSourceRow> {
    const [source] = await this.db.select().from(dataSource).where(eq(dataSource.id, id));
    if (!source) throw notFound('Fonte de dados');
    return this.withParams(source);
  }

  private async withParams(
    source: typeof dataSource.$inferSelect,
  ): Promise<DataSourceRow> {
    return {
      ...source,
      params: await this.db
        .select()
        .from(dataSourceParam)
        .where(eq(dataSourceParam.dataSourceId, source.id)),
    };
  }

  async upsertDataSource(
    input: {
      id?: string;
      siteId: string;
      name: string;
      collectionId: string;
      kind: DataSourceRow['kind'];
      query: ItemQuery & { limit?: number };
      resultShape: DataSourceRow['resultShape'];
      cacheTtlSeconds?: number | null;
      timeoutMs?: number;
      onError?: DataSourceRow['onError'];
      params: {
        name: string;
        source: string;
        sourceKey?: string;
        defaultValue?: string;
        sampleValue?: string;
      }[];
    },
    actor?: string,
  ) {
    await this.getCollection({ id: input.collectionId });
    const id = input.id || newId();
    const values = {
      siteId: input.siteId,
      name: input.name,
      collectionId: input.collectionId,
      kind: input.kind,
      query: input.query,
      resultShape: input.resultShape || 'LIST',
      cacheTtlSeconds: input.cacheTtlSeconds || null,
      timeoutMs: input.timeoutMs || 2000,
      onError: input.onError || 'STALE',
      updatedBy: actor,
      updatedAt: new Date(),
    } as const;
    await this.db.transaction(async (transaction) => {
      await transaction
        .insert(dataSource)
        .values({ id, ...values, createdBy: actor })
        .onConflictDoUpdate({ target: dataSource.id, set: values });
      await transaction
        .delete(dataSourceParam)
        .where(eq(dataSourceParam.dataSourceId, id));
      if (input.params.length) {
        await transaction.insert(dataSourceParam).values(
          input.params.map((param) => ({
            dataSourceId: id,
            name: param.name,
            source: param.source as 'FIXED',
            sourceKey: param.sourceKey || null,
            defaultValue: param.defaultValue || null,
            sampleValue: param.sampleValue || null,
          })),
        );
      }
    });
    return this.getDataSource(id);
  }

  async deleteDataSource(id: string) {
    await this.db.delete(dataSource).where(eq(dataSource.id, id));
  }

  /**
   * Resolve uma fonte para renderização. Parâmetros chegam como "route.<nome>",
   * "query.<nome>" ou
   * "<nome>".
   * Resultado LIST: { items, total, nextCursor, detailBasePath }; SINGLE: { item }; erro
   * com HIDE:
   * { hidden: true }.
   */
  async resolve(
    id: string,
    input: {
      locale?: string;
      params: Record<string, string>;
      limit?: number;
      cursor?: string;
      useSample?: boolean;
    },
  ) {
    const source = await this.getDataSource(id);
    const collectionRow = await this.getCollection({ id: source.collectionId });
    const effectiveParams: Record<string, string> = {};
    for (const param of source.params) {
      const key = param.sourceKey || param.name;
      const value = input.useSample
        ? param.sampleValue
        : param.source === 'ROUTE_PARAM'
          ? input.params[`route.${key}`]
          : param.source === 'QUERY_STRING'
            ? input.params[`query.${key}`]
            : param.source === 'FIXED'
              ? param.defaultValue
              : undefined;
      const resolvedValue =
        value ?? input.params[param.name] ?? param.defaultValue ?? undefined;
      if (resolvedValue != null && resolvedValue !== '')
        effectiveParams[param.name] = resolvedValue;
    }
    const query = source.query as ItemQuery & { limit?: number };
    const filters = (query.filters ?? [])
      .map((filter) => ({
        ...filter,
        value:
          typeof filter.value === 'string'
            ? filter.value.replace(
                /\{\{\s*param\.([a-zA-Z0-9_]+)\s*\}\}/g,
                (_, paramName: string) => effectiveParams[paramName] ?? '',
              )
            : filter.value,
      }))
      .filter((filter) => filter.value !== '' && filter.value != null);
    const limit = Math.max(1, Math.min(100, input.limit || query.limit || 12));
    const ttl = source.cacheTtlSeconds ?? collectionRow.cacheTtlSeconds;
    const requestHash = hash({
      eff: effectiveParams,
      filters,
      limit,
      cursor: input.cursor,
      locale: input.locale,
    });
    const key = `catalog:ds:${source.id}:${source.rowVersion}:${requestHash}`;
    const redis = getRedis();

    const compute = async () => {
      if (source.resultShape === 'SINGLE') {
        const slug = filters.find(
          (filter) => filter.field === 'slug' && filter.operator === 'eq',
        )?.value;
        const idFilter = filters.find(
          (filter) => filter.field === 'id' && filter.operator === 'eq',
        )?.value;
        if (slug != null || idFilter != null)
          return {
            item: await this.getItem(collectionRow, {
              slug: slug as string | undefined,
              id: idFilter as string | undefined,
            }),
          };
        const result = await this.queryItems(
          collectionRow,
          { ...query, filters },
          effectiveParams,
          1,
        );
        return { item: result.items[0] ?? null };
      }
      const result = await this.queryItems(
        collectionRow,
        { ...query, filters },
        effectiveParams,
        limit,
        input.cursor,
      );
      const detailBasePath = collectionRow.detailRoutePattern
        ? collectionRow.detailRoutePattern.replace(/\/:[^/]+$/, '')
        : undefined;
      return { ...result, detailBasePath };
    };

    if (redis && ttl > 0) {
      try {
        const hit = await redis.get(key);
        if (hit)
          return { result: JSON.parse(hit) as unknown, fromCache: true, stale: false };
      } catch {
        /* sem cache */
      }
    }
    try {
      const result = await Promise.race([
        compute(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('Tempo esgotado resolvendo a fonte')),
            Math.max(source.timeoutMs, 6500),
          ),
        ),
      ]);
      if (redis && ttl > 0) {
        const json = JSON.stringify(result);
        redis
          .multi()
          .set(key, json, 'EX', ttl)
          .set(
            `stale:${key}`,
            json,
            'EX',
            ttl + collectionRow.staleWhileRevalidateSeconds,
          )
          .exec()
          .catch(() => undefined);
      }
      return { result, fromCache: false, stale: false };
    } catch (error) {
      this.log.warn(`Fonte ${source.name}: ${(error as Error).message}`);
      if (source.onError === 'STALE' && redis) {
        const old = await redis.get(`stale:${key}`).catch(() => null);
        if (old)
          return { result: JSON.parse(old) as unknown, fromCache: true, stale: true };
      }
      if (source.onError === 'HIDE' || source.onError === 'STALE')
        return { result: { hidden: true, error: true }, fromCache: false, stale: false };
      return {
        result:
          source.resultShape === 'SINGLE'
            ? { item: null, error: true }
            : { items: [], total: 0, error: true },
        fromCache: false,
        stale: false,
      };
    }
  }
}
