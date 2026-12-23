/**
 * @cms/db-kit — colunas e restrições compartilhadas por todos os schemas Drizzle.
 * Convenções: PK UUIDv7 gerada na aplicação, timestamptz, auditoria em texto (ainda sem
 * autenticação: o ator é um identificador livre, que vira o ID do usuário quando a
 * autenticação entrar),
 * concorrência otimista por row_version, exclusão lógica por deleted_at.
 */
import { sql, type SQL } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type PgColumn,
  type PgSchema,
} from 'drizzle-orm/pg-core';

/* ---------- colunas básicas ---------- */

export const primaryKeyColumn = () => uuid('id').primaryKey();
export const tstz = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

export const audit = () => ({
  createdAt: tstz('created_at').notNull().defaultNow(),
  createdBy: text('created_by'),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
  updatedBy: text('updated_by'),
});
export const rowVersion = () => ({
  rowVersion: integer('row_version').notNull().default(0),
});
export const softDelete = () => ({ deletedAt: tstz('deleted_at') });

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

/** Ponto geográfico (PostGIS). Valor no formato EWKT: 'SRID=4326;POINT(lng lat)'. */
export const geographyPoint = customType<{ data: string; driverData: string }>({
  dataType: () => 'geography(Point,4326)',
});

/** CHECK (col IN ('A','B',...)) com literais embutidos (necessário para DDL). */
export function oneOf(name: string, column: PgColumn, values: readonly string[]) {
  const list = values.map((value) => `'${value.replace(/'/g, "''")}'`).join(', ');
  return check(name, sql`${column} in (${sql.raw(list)})`);
}
export const rawIn = (column: string, values: readonly string[]): SQL =>
  sql.raw(`${column} in (${values.map((value) => `'${value}'`).join(', ')})`);

/* ---------- padrão único de versionamento ---------- */

/** Todo conteúdo publicável do CMS. */
export const CONTENT_KINDS = [
  'PAGE',
  'TEMPLATE',
  'FRAGMENT',
  'MENU',
  'THEME',
  'FORM',
] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const VERSION_STATUS = [
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'SCHEDULED',
  'PUBLISHED',
  'SUPERSEDED',
  'UNPUBLISHED',
  'DISCARDED',
] as const;
export type VersionStatus = (typeof VERSION_STATUS)[number];
/** Estados "abertos": no máximo uma versão aberta por item. */
export const OPEN_STATUS = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED'] as const;

/** Colunas da cabeça (o item): ponteiros para a versão publicada e a versão aberta. */
export const headColumns = () => ({
  publishedVersionId: uuid('published_version_id'),
  draftVersionId: uuid('draft_version_id'),
  firstPublishedAt: tstz('first_published_at'),
  lastPublishedAt: tstz('last_published_at'),
});

/** Colunas comuns a toda tabela <item>_version. */
export const versionColumns = () => ({
  id: primaryKeyColumn(),
  versionNumber: integer('version_number').notNull(),
  status: text('status', { enum: VERSION_STATUS }).notNull().default('DRAFT'),
  basedOnVersionId: uuid('based_on_version_id'),
  workflowId: uuid('workflow_id'),
  currentStep: smallint('current_step'),
  submittedAt: tstz('submitted_at'),
  submittedBy: text('submitted_by'),
  publishAt: tstz('publish_at'),
  unpublishAt: tstz('unpublish_at'),
  publishedAt: tstz('published_at'),
  publishedBy: text('published_by'),
  supersededAt: tstz('superseded_at'),
  changeNote: text('change_note'),
  contentHash: text('content_hash'),
  ...audit(),
  ...rowVersion(),
});

/**
 * Restrições comuns: numeração única, uma versão aberta, uma publicada, status válido.
 */
export function versionConstraints(
  table: string,
  columns: { status: PgColumn; versionNumber: PgColumn; publishAt: PgColumn },
  headId: PgColumn,
) {
  return [
    unique(`${table}_number_uq`).on(headId, columns.versionNumber),
    uniqueIndex(`${table}_one_open_ux`).on(headId).where(rawIn('status', OPEN_STATUS)),
    uniqueIndex(`${table}_one_published_ux`)
      .on(headId)
      .where(sql.raw(`status = 'PUBLISHED'`)),
    index(`${table}_scheduled_ix`)
      .on(columns.publishAt)
      .where(sql.raw(`status = 'SCHEDULED'`)),
    oneOf(`${table}_status_ck`, columns.status, VERSION_STATUS),
  ];
}

/*
 * ---------- outbox / idempotência (em todo serviço que publica ou consome eventos)
 * ----------
 */

export function messagingTables(schema: PgSchema) {
  const outboxEvent = schema.table(
    'outbox_event',
    {
      id: primaryKeyColumn(),
      aggregateType: text('aggregate_type').notNull(),
      aggregateId: text('aggregate_id').notNull(),
      type: text('type').notNull(),
      payload: jsonb('payload').notNull(),
      occurredAt: tstz('occurred_at').notNull().defaultNow(),
      publishedAt: tstz('published_at'),
      attempts: integer('attempts').notNull().default(0),
    },
    (table) => [
      index('outbox_event_pending_ix')
        .on(table.occurredAt)
        .where(sql.raw('published_at is null')),
    ],
  );
  const processedEvent = schema.table('processed_event', {
    eventId: uuid('event_id').primaryKey(),
    consumer: text('consumer').notNull(),
    processedAt: tstz('processed_at').notNull().defaultNow(),
  });
  return { outboxEvent, processedEvent };
}
