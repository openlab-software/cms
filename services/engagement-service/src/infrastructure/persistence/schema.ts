/**
 * engagement-service — newsletter, submissões de formulário, consentimento, LGPD (schema
 * `engagement`).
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
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { audit, bytea, messagingTables, primaryKeyColumn, tstz } from '@cms/db-kit';

export const engagement = pgSchema('engagement');

export const newsletterList = engagement.table(
  'newsletter_list',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    doubleOptIn: boolean('double_opt_in').notNull().default(true),
    // plataforma de e-mail (integration.connection), opcional
    connectionId: uuid('connection_id'),
    externalListRef: text('external_list_ref'),
    isActive: boolean('is_active').notNull().default(true),
    ...audit(),
  },
  (table) => [unique('newsletter_list_code_uq').on(table.siteId, table.code)],
);

export const subscriber = engagement.table(
  'subscriber',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    emailNormalized: text('email_normalized').notNull(),
    name: text('name'),
    locale: text('locale'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (table) => [unique('subscriber_email_uq').on(table.siteId, table.emailNormalized)],
);

export const subscription = engagement.table(
  'subscription',
  {
    subscriberId: uuid('subscriber_id')
      .notNull()
      .references(() => subscriber.id),
    listId: uuid('list_id')
      .notNull()
      .references(() => newsletterList.id),
    status: text('status', {
      enum: ['PENDING', 'ACTIVE', 'UNSUBSCRIBED', 'BOUNCED', 'COMPLAINED'],
    }).notNull(),
    confirmTokenHash: text('confirm_token_hash'),
    confirmExpiresAt: tstz('confirm_expires_at'),
    subscribedAt: tstz('subscribed_at'),
    confirmedAt: tstz('confirmed_at'),
    unsubscribedAt: tstz('unsubscribed_at'),
    sourcePageId: uuid('source_page_id'),
    sourceBlockId: uuid('source_block_id'),
    utm: jsonb('utm'),
  },
  (table) => [primaryKey({ columns: [table.subscriberId, table.listId] })],
);

/**
 * Submissões. A definição do formulário é publicável e vive no content-service
 * (content.form_version).
 */
export const formSubmission = engagement.table(
  'form_submission',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    formId: uuid('form_id').notNull(),
    formVersionId: uuid('form_version_id').notNull(),
    submittedAt: tstz('submitted_at').notNull().defaultNow(),
    pageId: uuid('page_id'),
    locale: text('locale'),
    dataEncrypted: bytea('data_encrypted').notNull(),
    dataSearch: jsonb('data_search'),
    triageStatus: text('triage_status', { enum: ['NEW', 'IN_PROGRESS', 'DONE'] })
      .notNull()
      .default('NEW'),
    assignee: text('assignee'),
    internalNotes: text('internal_notes'),
    purgeAfter: tstz('purge_after').notNull(),
  },
  (table) => [index('form_submission_form_ix').on(table.formId, table.submittedAt)],
);

export const consentRecord = engagement.table(
  'consent_record',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    subjectKind: text('subject_kind', {
      enum: ['ANON_VISITOR', 'SUBSCRIBER', 'FORM_SUBMITTER'],
    }).notNull(),
    subjectId: text('subject_id').notNull(),
    purpose: text('purpose').notNull(),
    granted: boolean('granted').notNull(),
    policyVersion: text('policy_version').notNull(),
    textShownHash: text('text_shown_hash').notNull(),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
    recordedAt: tstz('recorded_at').notNull().defaultNow(),
  },
  (table) => [index('consent_subject_ix').on(table.subjectKind, table.subjectId)],
);

export const emailTemplate = engagement.table(
  'email_template',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(),
    locale: text('locale').notNull(),
    subject: text('subject').notNull(),
    bodyMjml: text('body_mjml').notNull(),
    variables: text('variables')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    version: integer('version').notNull(),
    ...audit(),
  },
  (table) => [
    unique('email_template_uq').on(table.siteId, table.code, table.locale, table.version),
  ],
);

export const dataSubjectRequest = engagement.table('data_subject_request', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  requesterEmail: text('requester_email').notNull(),
  kind: text('kind', {
    enum: ['ACCESS', 'CORRECTION', 'PORTABILITY', 'ERASURE'],
  }).notNull(),
  status: text('status', { enum: ['OPEN', 'IN_PROGRESS', 'DONE', 'REJECTED'] })
    .notNull()
    .default('OPEN'),
  dueAt: tstz('due_at').notNull(),
  handledBy: text('handled_by'),
  serviceConfirmations: jsonb('service_confirmations').notNull().default({}),
  createdAt: tstz('created_at').notNull().defaultNow(),
  closedAt: tstz('closed_at'),
});

export const retentionPolicy = engagement.table(
  'retention_policy',
  {
    siteId: uuid('site_id').notNull(),
    dataKind: text('data_kind').notNull(),
    retentionDays: integer('retention_days').notNull(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.dataKind] })],
);

export const { outboxEvent, processedEvent } = messagingTables(engagement);
