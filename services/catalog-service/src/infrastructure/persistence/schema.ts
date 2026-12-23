/**
 * catalog-service — coleções genéricas e fontes de dados (schema `catalog`).
 * Agnóstico de domínio: cursos, unidades, produtos, eventos... são todos "coleções"
 * definidas no admin.
 * Uma coleção pode guardar itens aqui (INTERNAL), ler de um sistema externo pelo
 * integration-service (EXTERNAL, leitura sob demanda com cache) ou espelhar itens
 * externos aqui (MIRRORED, via
 * sincronização).
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  audit,
  messagingTables,
  oneOf,
  primaryKeyColumn,
  rowVersion,
  softDelete,
  tstz,
} from '@cms/db-kit';

export const catalog = pgSchema('catalog');

export const collection = catalog.table(
  'collection',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(), // 'courses', 'units', 'products'
    name: text('name').notNull(),
    description: text('description'),
    /**
     * JSON Schema dos itens. Extensões: x-title, x-slug, x-translatable, x-filterable,
     * x-sortable, x-relation (referência a outra coleção), x-media (asset do
     * media-service).
     */
    itemSchema: jsonb('item_schema').notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    sourceKind: text('source_kind', {
      enum: ['INTERNAL', 'EXTERNAL', 'MIRRORED'],
    }).notNull(),
    connectionId: uuid('connection_id'), // integration.connection (EXTERNAL e MIRRORED)
    // nome da entidade no conector, ex.: 'courses'
    externalEntity: text('external_entity'),
    cacheTtlSeconds: integer('cache_ttl_seconds').notNull().default(300),
    staleWhileRevalidateSeconds: integer('stale_while_revalidate_seconds')
      .notNull()
      .default(3600),
    detailRoutePattern: text('detail_route_pattern'), // ex.: '/cursos/:slug'
    // módulo que criou a coleção (ex.: 'commerce'), se houver
    moduleCode: text('module_code'),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('collection_code_ux')
      .on(table.siteId, table.code)
      .where(sql.raw('deleted_at is null')),
    oneOf('collection_source_kind_ck', table.sourceKind, [
      'INTERNAL',
      'EXTERNAL',
      'MIRRORED',
    ]),
  ],
);

/**
 * Itens de coleções INTERNAL e MIRRORED. Campos do item em `data`, validados pelo
 * item_schema.
 */
export const item = catalog.table(
  'item',
  {
    id: primaryKeyColumn(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collection.id),
    siteId: uuid('site_id').notNull(),
    slug: text('slug'),
    externalSystem: text('external_system'),
    externalId: text('external_id'),
    data: jsonb('data').notNull(), // idioma padrão
    status: text('status', { enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] })
      .notNull()
      .default('DRAFT'),
    publishedAt: tstz('published_at'),
    sortKey: text('sort_key'),
    sourceHash: text('source_hash'), // MIRRORED: detecta mudança na origem
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('item_slug_ux')
      .on(table.collectionId, table.slug)
      .where(sql.raw('slug is not null and deleted_at is null')),
    uniqueIndex('item_external_ux')
      .on(table.collectionId, table.externalSystem, table.externalId)
      .where(sql.raw('external_id is not null')),
    index('item_data_gin').using('gin', table.data),
    index('item_listing_ix').on(table.collectionId, table.status, table.sortKey),
  ],
);

export const itemTranslation = catalog.table(
  'item_translation',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    data: jsonb('data').notNull(), // só campos x-translatable
    sourceHash: text('source_hash').notNull(),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.locale] })],
);

export const itemRelation = catalog.table(
  'item_relation',
  {
    fromItemId: uuid('from_item_id')
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    toItemId: uuid('to_item_id')
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.fromItemId, table.field, table.toItemId] }),
    index('item_relation_reverse_ix').on(table.toItemId, table.field),
  ],
);

/**
 * Fonte de dados: uma consulta reutilizável sobre uma coleção (interna ou externa).
 * kind QUERY: filtros/ordenação/limite; MANUAL: itens escolhidos; CONTEXTUAL: depende da
 * rota (ex.:
 * :slug);
 * NEARBY: ordena por distância de um campo geográfico.
 */
export const dataSource = catalog.table('data_source', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  collectionId: uuid('collection_id')
    .notNull()
    .references(() => collection.id),
  kind: text('kind', { enum: ['QUERY', 'MANUAL', 'CONTEXTUAL', 'NEARBY'] }).notNull(),
  query: jsonb('query').notNull(), // { filters, sort, limit, fields, include }
  resultShape: text('result_shape', { enum: ['LIST', 'SINGLE'] })
    .notNull()
    .default('LIST'),
  cacheTtlSeconds: integer('cache_ttl_seconds'), // null = herda da coleção
  timeoutMs: integer('timeout_ms').notNull().default(2000),
  onError: text('on_error', { enum: ['STALE', 'HIDE', 'EMPTY'] })
    .notNull()
    .default('STALE'),
  isActive: boolean('is_active').notNull().default(true),
  ...audit(),
  ...rowVersion(),
});

export const dataSourceParam = catalog.table(
  'data_source_param',
  {
    dataSourceId: uuid('data_source_id')
      .notNull()
      .references(() => dataSource.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    source: text('source', {
      enum: ['QUERY_STRING', 'ROUTE_PARAM', 'GEO_IP', 'PAGE_CONTEXT', 'FIXED'],
    }).notNull(),
    sourceKey: text('source_key'),
    defaultValue: text('default_value'),
    sampleValue: text('sample_value'), // usado na pré-visualização do admin
  },
  (table) => [primaryKey({ columns: [table.dataSourceId, table.name] })],
);

export const { outboxEvent, processedEvent } = messagingTables(catalog);
