import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { notFound } from '@cms/service-kit';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';

const { site, siteDomain, siteLocale, breakpoint } = schema;

export interface SiteView {
  id: string; code: string; name: string; defaultLocale: string; timezone: string;
  hostnames: string[]; settings: Record<string, unknown>;
}

@Injectable()
export class SiteService {
  constructor(@Inject(DB) private readonly db: ContentDb) {}

  async get(siteId: string): Promise<SiteView> {
    const [s] = await this.db.select().from(site).where(eq(site.id, siteId));
    if (!s) throw notFound('Site');
    const hosts = await this.db.select().from(siteDomain).where(eq(siteDomain.siteId, s.id));
    return {
      id: s.id, code: s.code, name: s.name, defaultLocale: s.defaultLocale, timezone: s.timezone,
      hostnames: hosts.map((h) => h.hostname), settings: (s.settings ?? {}) as Record<string, unknown>,
    };
  }

  /**
   * Resolve o site pelo host. No MVP, se o host não estiver cadastrado e existir um único site,
   * ele é usado (facilita rodar em localhost e atrás de proxies sem configurar domínios).
   */
  async byHost(hostname: string): Promise<SiteView> {
    const host = (hostname ?? '').toLowerCase().replace(/:\d+$/, '');
    const [d] = await this.db.select().from(siteDomain).where(eq(siteDomain.hostname, host));
    if (d) return this.get(d.siteId);
    const all = await this.db.select({ id: site.id }).from(site).limit(2);
    if (all.length === 1 && process.env.SINGLE_SITE_FALLBACK !== 'false') return this.get(all[0].id);
    throw notFound(`Site para o host ${host}`);
  }

  async locales(siteId: string) {
    return this.db.select().from(siteLocale).where(eq(siteLocale.siteId, siteId));
  }

  async breakpoints(siteId: string) {
    return this.db.select().from(breakpoint).where(eq(breakpoint.siteId, siteId));
  }

  async defaultSiteId(): Promise<string | null> {
    const [s] = await this.db.select({ id: site.id }).from(site).limit(1);
    return s?.id ?? null;
  }
}
