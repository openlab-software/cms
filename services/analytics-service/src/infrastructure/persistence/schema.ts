/**
 * analytics-service — eventos brutos e agregados (schema `analytics`).
 * Tabela `event` ainda sem particionamento; com volume alto, particionar por dia via
 * migração SQL manual.
 */
import {
  bigint,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  smallint,
  text,
  uuid,
  date,
} from 'drizzle-orm/pg-core';
import { tstz } from '@cms/db-kit';

export const analytics = pgSchema('analytics');

export const event = analytics.table(
  'event',
  {
    eventId: uuid('event_id').notNull(),
    occurredAt: tstz('occurred_at').notNull(),
    receivedAt: tstz('received_at').notNull().defaultNow(),
    siteId: uuid('site_id').notNull(),
    eventType: text('event_type').notNull(),
    visitorId: text('visitor_id'),
    sessionId: text('session_id'),
    pageId: uuid('page_id'),
    pageVersionId: uuid('page_version_id'),
    locale: text('locale'),
    path: text('path').notNull(),
    blockId: uuid('block_id'),
    blockType: text('block_type'),
    collectionCode: text('collection_code'),
    itemRef: text('item_ref'),
    target: text('target'),
    referrerHost: text('referrer_host'),
    utmSource: text('utm_source'),
    utmMedium: text('utm_medium'),
    utmCampaign: text('utm_campaign'),
    utmContent: text('utm_content'),
    utmTerm: text('utm_term'),
    deviceType: text('device_type'),
    country: text('country'),
    region: text('region'),
    city: text('city'),
    viewportW: smallint('viewport_w'),
    valueNum: doublePrecision('value_num'),
    props: jsonb('props'),
  },
  (table) => [
    primaryKey({ columns: [table.occurredAt, table.eventId] }),
    index('event_site_type_ix').on(table.siteId, table.eventType, table.occurredAt),
  ],
);

const counters = () => ({
  views: bigint('views', { mode: 'number' }).notNull().default(0),
  visitors: bigint('visitors', { mode: 'number' }).notNull().default(0),
  sessions: bigint('sessions', { mode: 'number' }).notNull().default(0),
});

export const pageDaily = analytics.table(
  'page_daily',
  {
    siteId: uuid('site_id').notNull(),
    pageId: uuid('page_id').notNull(),
    locale: text('locale').notNull(),
    day: date('day').notNull(),
    ...counters(),
    entrances: bigint('entrances', { mode: 'number' }).notNull().default(0),
    exits: bigint('exits', { mode: 'number' }).notNull().default(0),
    bounces: bigint('bounces', { mode: 'number' }).notNull().default(0),
    avgEngagedSeconds: numeric('avg_engaged_seconds', { precision: 8, scale: 2 }),
    avgScrollDepth: numeric('avg_scroll_depth', { precision: 5, scale: 2 }),
    p75LcpMs: integer('p75_lcp_ms'),
    p75InpMs: integer('p75_inp_ms'),
    p75Cls: numeric('p75_cls', { precision: 5, scale: 3 }),
  },
  (table) => [primaryKey({ columns: [table.pageId, table.locale, table.day] })],
);

export const blockDaily = analytics.table(
  'block_daily',
  {
    blockId: uuid('block_id').notNull(),
    pageId: uuid('page_id').notNull(),
    day: date('day').notNull(),
    impressions: bigint('impressions', { mode: 'number' }).notNull().default(0),
    clicks: bigint('clicks', { mode: 'number' }).notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.blockId, table.day] })],
);

/**
 * Desempenho de itens de coleções (cursos, produtos...): visualizações de detalhe e
 * cliques de CTA.
 */
export const itemDaily = analytics.table(
  'item_daily',
  {
    siteId: uuid('site_id').notNull(),
    collectionCode: text('collection_code').notNull(),
    itemRef: text('item_ref').notNull(),
    day: date('day').notNull(),
    detailViews: bigint('detail_views', { mode: 'number' }).notNull().default(0),
    ctaClicks: bigint('cta_clicks', { mode: 'number' }).notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.siteId, table.collectionCode, table.itemRef, table.day],
    }),
  ],
);

export const acquisitionDaily = analytics.table(
  'acquisition_daily',
  {
    siteId: uuid('site_id').notNull(),
    day: date('day').notNull(),
    channel: text('channel').notNull(),
    referrerHost: text('referrer_host').notNull().default(''),
    utmCampaign: text('utm_campaign').notNull().default(''),
    sessions: bigint('sessions', { mode: 'number' }).notNull().default(0),
    visitors: bigint('visitors', { mode: 'number' }).notNull().default(0),
    // { newsletter: 3, form: 5, cta: 12 }
    conversions: jsonb('conversions').notNull().default({}),
  },
  (table) => [
    primaryKey({
      columns: [
        table.siteId,
        table.day,
        table.channel,
        table.referrerHost,
        table.utmCampaign,
      ],
    }),
  ],
);

export const notFoundDaily = analytics.table(
  'not_found_daily',
  {
    siteId: uuid('site_id').notNull(),
    day: date('day').notNull(),
    path: text('path').notNull(),
    hits: bigint('hits', { mode: 'number' }).notNull().default(0),
    topReferrer: text('top_referrer'),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.day, table.path] })],
);

export const redirectDaily = analytics.table(
  'redirect_daily',
  {
    redirectId: uuid('redirect_id').notNull(),
    day: date('day').notNull(),
    hits: bigint('hits', { mode: 'number' }).notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.redirectId, table.day] })],
);
