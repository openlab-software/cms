import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { fromStruct, fromTimestamp } from '@cms/service-kit';
import { DB, schema, type AnalyticsDb } from '../infrastructure/db.js';

const { event } = schema;
const ALLOWED = new Set(['page_view', 'block_click', 'cta_click', 'form_submit', 'newsletter_subscribe', 'search', 'item_view', 'not_found']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrNull = (v?: string) => (v && UUID_RE.test(v) ? v : null);

/** Ingestão de eventos do site e consultas simples (MVP: direto na tabela de eventos, sem agregações diárias). */
@Injectable()
export class AnalyticsService {
  constructor(@Inject(DB) private readonly db: AnalyticsDb) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async ingest(siteId: string, events: any[], geo: { country?: string; region?: string; city?: string }) {
    const rows = events.filter((e) => ALLOWED.has(e.eventType) && UUID_RE.test(e.eventId) && e.path).slice(0, 100).map((e) => ({
      eventId: e.eventId, occurredAt: fromTimestamp(e.occurredAt) ?? new Date(), siteId, eventType: e.eventType,
      visitorId: e.visitorId || null, sessionId: e.sessionId || null, pageId: uuidOrNull(e.pageId), pageVersionId: uuidOrNull(e.pageVersionId),
      locale: e.locale || null, path: String(e.path).slice(0, 500), blockId: uuidOrNull(e.blockId), blockType: e.blockType || null,
      collectionCode: e.collectionCode || null, itemRef: e.itemRef || null, target: e.target ? String(e.target).slice(0, 500) : null,
      referrerHost: e.referrerHost || null, utmSource: e.utm?.utm_source ?? null, utmMedium: e.utm?.utm_medium ?? null,
      utmCampaign: e.utm?.utm_campaign ?? null, deviceType: e.deviceType || null, viewportW: e.viewportW || null,
      country: geo.country || null, region: geo.region || null, city: geo.city || null, props: e.props ? fromStruct(e.props) : null,
    }));
    if (rows.length) await this.db.insert(event).values(rows).onConflictDoNothing();
    return rows.length;
  }

  async overview(siteId: string, from: Date, to: Date) {
    const range = and(eq(event.siteId, siteId), gte(event.occurredAt, from), lt(event.occurredAt, to));
    const [byType, topPaths, [visitors]] = await Promise.all([
      this.db.select({ type: event.eventType, n: count() }).from(event).where(range).groupBy(event.eventType),
      this.db.select({ path: event.path, n: count() }).from(event).where(and(range, eq(event.eventType, 'page_view')))
        .groupBy(event.path).orderBy(desc(count())).limit(10),
      this.db.select({ n: sql<number>`count(distinct ${event.visitorId})::int` }).from(event).where(range),
    ]);
    return {
      from: from.toISOString(), to: to.toISOString(), visitors: visitors?.n ?? 0,
      events: Object.fromEntries(byType.map((r) => [r.type, r.n])), topPages: topPaths,
    };
  }
}
