import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { matchPattern, normalizePath } from '../domain/routes.js';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import { SiteService } from './site.service.js';

const { page, pageLocale, versionSnapshot, fragment } = schema;

/** Leitura do que está publicado: casa a URL com a página e devolve o snapshot pronto para renderizar. */
@Injectable()
export class SnapshotsService {
  constructor(@Inject(DB) private readonly db: ContentDb, private readonly sites: SiteService) {}

  async match(siteId: string, rawPath: string, localeHint?: string) {
    const site = await this.sites.get(siteId);
    const locales = (await this.sites.locales(siteId)).filter((l) => l.isEnabled);
    let path = normalizePath(decodeURI(rawPath || '/'));
    let locale = site.defaultLocale;
    for (const l of locales) {
      const prefix = l.urlPrefix ? normalizePath(l.urlPrefix) : null;
      if (prefix && prefix !== '/' && (path === prefix || path.startsWith(prefix + '/'))) {
        locale = l.locale;
        path = normalizePath(path.slice(prefix.length) || '/');
        break;
      }
    }
    if (localeHint && locales.some((l) => l.locale === localeHint) && locale === site.defaultLocale) locale = localeHint;

    const candidates = await this.db
      .select({ pageId: page.id, versionId: page.publishedVersionId, fullPath: pageLocale.fullPath, isPattern: pageLocale.isPattern })
      .from(pageLocale)
      .innerJoin(page, eq(page.id, pageLocale.pageId))
      .where(and(
        eq(pageLocale.siteId, siteId), eq(pageLocale.locale, locale), eq(pageLocale.isEnabled, true), isNull(pageLocale.deletedAt),
        isNull(page.deletedAt), eq(page.isActive, true), isNotNull(page.publishedVersionId),
      ));

    // rotas fixas têm prioridade sobre padrões; entre padrões, o mais específico (mais segmentos fixos) vence
    let hit: { pageId: string; versionId: string; params: Record<string, string>; isPattern: boolean } | null = null;
    const exact = candidates.find((c) => !c.isPattern && c.fullPath === path);
    if (exact) hit = { pageId: exact.pageId, versionId: exact.versionId!, params: {}, isPattern: false };
    else {
      const patterns = candidates.filter((c) => c.isPattern)
        .sort((a, b) => b.fullPath.split('/').filter((s) => s && !s.startsWith(':')).length - a.fullPath.split('/').filter((s) => s && !s.startsWith(':')).length);
      for (const c of patterns) {
        const params = matchPattern(c.fullPath, path);
        if (params) { hit = { pageId: c.pageId, versionId: c.versionId!, params, isPattern: true }; break; }
      }
    }
    if (!hit) return { found: false, locale };

    const [snap] = await this.db.select().from(versionSnapshot).where(and(
      eq(versionSnapshot.contentKind, 'PAGE'), eq(versionSnapshot.versionId, hit.versionId), eq(versionSnapshot.locale, locale),
    ));
    if (!snap) return { found: false, locale }; // idioma oculto por tradução incompleta (política HIDE)
    return {
      found: true, pageId: hit.pageId, versionId: hit.versionId, locale, routeParams: hit.params, isPattern: hit.isPattern,
      snapshot: snap.snapshot, layoutCss: snap.layoutCss ?? '', layoutCssHash: snap.layoutCssHash ?? '',
    };
  }

  async publishedPaths(siteId: string) {
    return this.db
      .select({ locale: pageLocale.locale, path: pageLocale.fullPath, lastPublishedAt: page.lastPublishedAt })
      .from(pageLocale)
      .innerJoin(page, eq(page.id, pageLocale.pageId))
      .where(and(
        eq(pageLocale.siteId, siteId), eq(pageLocale.isPattern, false), eq(pageLocale.isEnabled, true), isNull(pageLocale.deletedAt),
        isNull(page.deletedAt), eq(page.isActive, true), isNotNull(page.publishedVersionId),
      ));
  }

  /** Fragmentos publicados do site no idioma (cai no idioma padrão se não houver snapshot no idioma pedido). */
  async publishedFragments(siteId: string, locale?: string) {
    const site = await this.sites.get(siteId);
    const loc = locale || site.defaultLocale;
    const rows = await this.db.select().from(fragment)
      .where(and(eq(fragment.siteId, siteId), isNull(fragment.deletedAt), isNotNull(fragment.publishedVersionId)));
    const out = [];
    for (const f of rows) {
      const snaps = await this.db.select().from(versionSnapshot)
        .where(and(eq(versionSnapshot.contentKind, 'FRAGMENT'), eq(versionSnapshot.versionId, f.publishedVersionId!)));
      const snap = snaps.find((s) => s.locale === loc) ?? snaps.find((s) => s.locale === site.defaultLocale);
      if (snap) out.push({ code: f.code, versionId: f.publishedVersionId!, snapshot: snap.snapshot, layoutCss: snap.layoutCss ?? '', placement: (f.placement ?? {}) as Record<string, unknown> });
    }
    return out;
  }
}
