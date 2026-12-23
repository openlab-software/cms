/**
 * integration-service — conectores, conexões, mapeamentos, caixas de entrada/saída
 * (schema
 * `integration`).
 * Agnóstico: o "modelo canônico" de cada fonte é o item_schema da coleção do
 * catalog-service ou o contrato de uma capacidade (pagamento, e-mail...). Ainda sem
 * autenticação: sem
 * clientes
 * OAuth.
 */
import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { audit, messagingTables, primaryKeyColumn, tstz } from '@cms/db-kit';

export const integration = pgSchema('integration');

/** Conectores instalados (registrados a partir do manifesto do pacote). */
export const connector = integration.table('connector', {
  id: text('id').primaryKey(), // 'generic-rest', 'lms-moodle'
  name: text('name').notNull(),
  version: text('version').notNull(),
  contractVersion: text('contract_version').notNull(),
  capabilities: text('capabilities').array().notNull(),
  manifest: jsonb('manifest').notNull(),
  moduleCode: text('module_code'),
  installedAt: tstz('installed_at').notNull().defaultNow(),
});

export const connection = integration.table('connection', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  connectorId: text('connector_id')
    .notNull()
    .references(() => connector.id),
  name: text('name').notNull(),
  config: jsonb('config').notNull(),
  /** Nomes de variáveis de ambiente; em produção, referências do cofre. */
  secretRefs: jsonb('secret_refs').notNull().default({}),
  mode: text('mode', { enum: ['SIMULATION', 'ACTIVE', 'PAUSED'] })
    .notNull()
    .default('SIMULATION'),
  primaryFor: text('primary_for')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  scheduleCron: text('schedule_cron'),
  syncCursor: text('sync_cursor'),
  allowedHosts: text('allowed_hosts')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  health: text('health', { enum: ['UNKNOWN', 'HEALTHY', 'DEGRADED', 'DOWN'] })
    .notNull()
    .default('UNKNOWN'),
  lastSuccessAt: tstz('last_success_at'),
  lastError: text('last_error'),
  ...audit(),
});

/**
 * Mapeamento por conexão e entidade: expressões JSONata entre o formato externo e o
 * schema canônico.
 */
export const fieldMapping = integration.table(
  'field_mapping',
  {
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => connection.id, { onDelete: 'cascade' }),
    entity: text('entity').notNull(), // 'courses' (coleção) ou 'Charge' (capacidade)
    direction: text('direction', { enum: ['INBOUND', 'OUTBOUND'] }).notNull(),
    version: integer('version').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    expression: jsonb('expression').notNull(),
    samplePayload: jsonb('sample_payload'),
    ...audit(),
  },
  (table) => [
    primaryKey({
      columns: [table.connectionId, table.entity, table.direction, table.version],
    }),
  ],
);

export const externalRef = integration.table(
  'external_ref',
  {
    entity: text('entity').notNull(),
    internalId: uuid('internal_id').notNull(),
    system: text('system').notNull(),
    externalId: text('external_id').notNull(),
    connectionId: uuid('connection_id'),
    lastSyncedHash: text('last_synced_hash'),
    updatedAt: tstz('updated_at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.entity, table.system, table.externalId] }),
    unique('external_ref_internal_uq').on(table.entity, table.internalId, table.system),
  ],
);

export const eventSubscription = integration.table('event_subscription', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  eventTypes: text('event_types').array().notNull(),
  filter: jsonb('filter'),
  targetKind: text('target_kind', { enum: ['WEBHOOK', 'CONNECTOR_ACTION'] }).notNull(),
  webhookUrl: text('webhook_url'),
  secretRef: text('secret_ref'),
  connectionId: uuid('connection_id'),
  action: text('action'),
  status: text('status', { enum: ['ACTIVE', 'PAUSED'] })
    .notNull()
    .default('ACTIVE'),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  ...audit(),
});

export const inboxMessage = integration.table(
  'inbox_message',
  {
    id: primaryKeyColumn(),
    connectionId: uuid('connection_id'),
    source: text('source', {
      enum: ['API_IMPORT', 'PROVIDER_WEBHOOK', 'SYNC'],
    }).notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    payload: jsonb('payload').notNull(),
    status: text('status', { enum: ['PENDING', 'PROCESSED', 'FAILED', 'DEAD'] })
      .notNull()
      .default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    receivedAt: tstz('received_at').notNull().defaultNow(),
    processedAt: tstz('processed_at'),
  },
  (table) => [
    unique('inbox_dedupe_uq').on(table.source, table.dedupeKey),
    index('inbox_pending_ix').on(table.receivedAt).where(sql.raw(`status = 'PENDING'`)),
  ],
);

export const delivery = integration.table(
  'delivery',
  {
    id: primaryKeyColumn(),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => eventSubscription.id),
    eventId: uuid('event_id').notNull(),
    eventType: text('event_type').notNull(),
    status: text('status', { enum: ['PENDING', 'DELIVERED', 'RETRYING', 'DEAD'] })
      .notNull()
      .default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: tstz('next_attempt_at'),
    lastStatusCode: integer('last_status_code'),
    lastError: text('last_error'),
    createdAt: tstz('created_at').notNull().defaultNow(),
    deliveredAt: tstz('delivered_at'),
  },
  (table) => [
    unique('delivery_once_uq').on(table.subscriptionId, table.eventId),
    index('delivery_due_ix')
      .on(table.nextAttemptAt)
      .where(sql.raw(`status in ('PENDING','RETRYING')`)),
  ],
);

export const eventLog = integration.table(
  'event_log',
  {
    sequence: bigserial('sequence', { mode: 'number' }).primaryKey(),
    eventId: uuid('event_id').notNull().unique(),
    siteId: uuid('site_id').notNull(),
    type: text('type').notNull(),
    subject: text('subject').notNull(),
    cloudEvent: jsonb('cloud_event').notNull(),
    occurredAt: tstz('occurred_at').notNull(),
  },
  (table) => [index('event_log_time_ix').on(table.occurredAt)],
);

export const syncRun = integration.table('sync_run', {
  id: primaryKeyColumn(),
  connectionId: uuid('connection_id')
    .notNull()
    .references(() => connection.id),
  entity: text('entity').notNull(),
  mode: text('mode', {
    enum: ['INCREMENTAL', 'FULL', 'RECONCILE', 'SIMULATION'],
  }).notNull(),
  startedAt: tstz('started_at').notNull().defaultNow(),
  finishedAt: tstz('finished_at'),
  status: text('status', { enum: ['RUNNING', 'SUCCEEDED', 'FAILED'] })
    .notNull()
    .default('RUNNING'),
  readCount: integer('read_count'),
  createdCount: integer('created_count'),
  updatedCount: integer('updated_count'),
  deactivatedCount: integer('deactivated_count'),
  failedCount: integer('failed_count'),
  cursorBefore: text('cursor_before'),
  cursorAfter: text('cursor_after'),
  reportKey: text('report_key'),
});

export const { outboxEvent, processedEvent } = messagingTables(integration);
