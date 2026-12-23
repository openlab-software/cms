import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { matchPattern, normalizePath } from '#domain/routes.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import { SiteService } from './site.service.js';

const { page, pageLocale, versionSnapshot, fragment, theme } = schema;

/**
 * Leitura do que está publicado: casa a URL com a página e devolve o snapshot pronto para
 * renderizar.
 */
@Injectable()
export class SnapshotsService {
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly sites: SiteService,
  ) {}

  async match(siteId: string, rawPath: string, localeHint?: string) {
    const site = await this.sites.get(siteId);
    const locales = (await this.sites.locales(siteId)).filter(
      (siteLocale) => siteLocale.isEnabled,
    );
    let path = normalizePath(decodeURI(rawPath || '/'));
    let locale = site.defaultLocale;
    for (const siteLocale of locales) {
      const prefix = siteLocale.urlPrefix ? normalizePath(siteLocale.urlPrefix) : null;
      if (
        prefix &&
        prefix !== '/' &&
        (path === prefix || path.startsWith(prefix + '/'))
      ) {
        locale = siteLocale.locale;
        path = normalizePath(path.slice(prefix.length) || '/');
        break;
      }
    }
    if (
      localeHint &&
      locales.some((siteLocale) => siteLocale.locale === localeHint) &&
      locale === site.defaultLocale
    )
      locale = localeHint;

    const candidates = await this.db
      .select({
        pageId: page.id,
        versionId: page.publishedVersionId,
        fullPath: pageLocale.fullPath,
        isPattern: pageLocale.isPattern,
      })
      .from(pageLocale)
      .innerJoin(page, eq(page.id, pageLocale.pageId))
      .where(
        and(
          eq(pageLocale.siteId, siteId),
          eq(pageLocale.locale, locale),
          eq(pageLocale.isEnabled, true),
          isNull(pageLocale.deletedAt),
          isNull(page.deletedAt),
          eq(page.isActive, true),
          isNotNull(page.publishedVersionId),
        ),
      );

    // rotas fixas têm prioridade sobre padrões; entre padrões, o mais específico (mais
    // segmentos fixos) vence
    let hit: {
      pageId: string;
      versionId: string;
      params: Record<string, string>;
      isPattern: boolean;
    } | null = null;
    const exact = candidates.find(
      (candidate) => !candidate.isPattern && candidate.fullPath === path,
    );
    if (exact)
      hit = {
        pageId: exact.pageId,
        versionId: exact.versionId!,
        params: {},
        isPattern: false,
      };
    else {
      const patterns = candidates
        .filter((candidate) => candidate.isPattern)
        .sort(
          (left, right) =>
            right.fullPath
              .split('/')
              .filter((segment) => segment && !segment.startsWith(':')).length -
            left.fullPath
              .split('/')
              .filter((segment) => segment && !segment.startsWith(':')).length,
        );
      for (const candidate of patterns) {
        const params = matchPattern(candidate.fullPath, path);
        if (params) {
          hit = {
            pageId: candidate.pageId,
            versionId: candidate.versionId!,
            params,
            isPattern: true,
          };
          break;
        }
      }
    }
    if (!hit) return { found: false, locale };

    const [snapshot] = await this.db
      .select()
      .from(versionSnapshot)
      .where(
        and(
          eq(versionSnapshot.contentKind, 'PAGE'),
          eq(versionSnapshot.versionId, hit.versionId),
          eq(versionSnapshot.locale, locale),
        ),
      );
    // idioma oculto por tradução incompleta (política HIDE)
    if (!snapshot) return { found: false, locale };
    return {
      found: true,
      pageId: hit.pageId,
      versionId: hit.versionId,
      locale,
      routeParams: hit.params,
      isPattern: hit.isPattern,
      snapshot: snapshot.snapshot,
      layoutCss: snapshot.layoutCss ?? '',
      layoutCssHash: snapshot.layoutCssHash ?? '',
    };
  }

  async publishedPaths(siteId: string) {
    return this.db
      .select({
        locale: pageLocale.locale,
        path: pageLocale.fullPath,
        lastPublishedAt: page.lastPublishedAt,
      })
      .from(pageLocale)
      .innerJoin(page, eq(page.id, pageLocale.pageId))
      .where(
        and(
          eq(pageLocale.siteId, siteId),
          eq(pageLocale.isPattern, false),
          eq(pageLocale.isEnabled, true),
          isNull(pageLocale.deletedAt),
          isNull(page.deletedAt),
          eq(page.isActive, true),
          isNotNull(page.publishedVersionId),
        ),
      );
  }

  /**
   * CSS do tema em uso no site. Sem tema publicado, o site fica com os valores padrão que
   * já traz.
   */
  async publishedTheme(siteId: string) {
    const [published] = await this.db
      .select({ versionId: versionSnapshot.versionId, css: versionSnapshot.layoutCss })
      .from(theme)
      .innerJoin(
        versionSnapshot,
        and(
          eq(versionSnapshot.contentKind, 'THEME'),
          eq(versionSnapshot.versionId, theme.publishedVersionId),
        ),
      )
      .where(
        and(eq(theme.siteId, siteId), eq(theme.isDefault, true), isNull(theme.deletedAt)),
      )
      .limit(1);
    return { versionId: published?.versionId ?? '', css: published?.css ?? '' };
  }

  /**
   * Fragmentos publicados do site no idioma (cai no idioma padrão se não houver snapshot
   * no idioma pedido).
   */
  async publishedFragments(siteId: string, locale?: string) {
    const site = await this.sites.get(siteId);
    const targetLocale = locale || site.defaultLocale;
    const rows = await this.db
      .select()
      .from(fragment)
      .where(
        and(
          eq(fragment.siteId, siteId),
          isNull(fragment.deletedAt),
          isNotNull(fragment.publishedVersionId),
        ),
      );
    const out = [];
    for (const fragmentRow of rows) {
      const snapshots = await this.db
        .select()
        .from(versionSnapshot)
        .where(
          and(
            eq(versionSnapshot.contentKind, 'FRAGMENT'),
            eq(versionSnapshot.versionId, fragmentRow.publishedVersionId!),
          ),
        );
      const snapshot =
        snapshots.find((candidate) => candidate.locale === targetLocale) ??
        snapshots.find((candidate) => candidate.locale === site.defaultLocale);
      if (snapshot)
        out.push({
          code: fragmentRow.code,
          versionId: fragmentRow.publishedVersionId!,
          snapshot: snapshot.snapshot,
          layoutCss: snapshot.layoutCss ?? '',
          placement: (fragmentRow.placement ?? {}) as Record<string, unknown>,
        });
    }
    return out;
  }
}
