import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { fromStruct, fromTimestamp } from '@cms/service-kit';
import { DB, schema, type AnalyticsDb } from '#infrastructure/db.js';

const { event } = schema;
const ALLOWED = new Set([
  'page_view',
  'block_click',
  'cta_click',
  'form_submit',
  'newsletter_subscribe',
  'search',
  'item_view',
  'not_found',
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrNull = (value?: string) => (value && UUID_RE.test(value) ? value : null);

/**
 * Ingestão de eventos do site e consultas simples (direto na tabela de eventos, sem
 * agregações diárias).
 */
@Injectable()
export class AnalyticsService {
  constructor(@Inject(DB) private readonly db: AnalyticsDb) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async ingest(
    siteId: string,
    events: any[],
    geo: { country?: string; region?: string; city?: string },
  ) {
    const rows = events
      .filter(
        (event) =>
          ALLOWED.has(event.eventType) && UUID_RE.test(event.eventId) && event.path,
      )
      .slice(0, 100)
      .map((event) => ({
        eventId: event.eventId,
        occurredAt: fromTimestamp(event.occurredAt) ?? new Date(),
        siteId,
        eventType: event.eventType,
        visitorId: event.visitorId || null,
        sessionId: event.sessionId || null,
        pageId: uuidOrNull(event.pageId),
        pageVersionId: uuidOrNull(event.pageVersionId),
        locale: event.locale || null,
        path: String(event.path).slice(0, 500),
        blockId: uuidOrNull(event.blockId),
        blockType: event.blockType || null,
        collectionCode: event.collectionCode || null,
        itemRef: event.itemRef || null,
        target: event.target ? String(event.target).slice(0, 500) : null,
        referrerHost: event.referrerHost || null,
        utmSource: event.utm?.utm_source ?? null,
        utmMedium: event.utm?.utm_medium ?? null,
        utmCampaign: event.utm?.utm_campaign ?? null,
        deviceType: event.deviceType || null,
        viewportW: event.viewportW || null,
        country: geo.country || null,
        region: geo.region || null,
        city: geo.city || null,
        props: event.props ? fromStruct(event.props) : null,
      }));
    if (rows.length) await this.db.insert(event).values(rows).onConflictDoNothing();
    return rows.length;
  }

  async overview(siteId: string, from: Date, to: Date) {
    const range = and(
      eq(event.siteId, siteId),
      gte(event.occurredAt, from),
      lt(event.occurredAt, to),
    );
    const [byType, topPaths, [visitors]] = await Promise.all([
      this.db
        .select({ type: event.eventType, total: count() })
        .from(event)
        .where(range)
        .groupBy(event.eventType),
      this.db
        .select({ path: event.path, total: count() })
        .from(event)
        .where(and(range, eq(event.eventType, 'page_view')))
        .groupBy(event.path)
        .orderBy(desc(count()))
        .limit(10),
      this.db
        .select({ total: sql<number>`count(distinct ${event.visitorId})::int` })
        .from(event)
        .where(range),
    ]);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      visitors: visitors?.total ?? 0,
      events: Object.fromEntries(byType.map((row) => [row.type, row.total])),
      topPages: topPaths,
    };
  }
}
