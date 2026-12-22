import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, like, sql } from 'drizzle-orm';
import { conflict, invalid, newId, notFound } from '@cms/service-kit';
import { emptyDocument, type BlockNode } from '../domain/document.js';
import { isPatternPath, normalizePath } from '../domain/routes.js';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import { KINDS } from './kinds.js';
import { SiteService } from './site.service.js';
import { VersionsService } from './versions.service.js';

const { page, pageLocale, pageVersion, pageVersionLocale, pagePathHistory, redirect, auditLog } = schema;
const SLUG_PATH_RE = /^[a-z0-9:_-]+(\/[a-z0-9:_-]+)*$/;

export interface CreatePageInput {
  siteId: string; parentPageId?: string; pageType: string; templateId?: string;
  title: string; locale: string; slug: string; actor?: string; initialTree?: BlockNode[];
}

/** Páginas: árvore do site, URLs por idioma e ciclo de vida do item. Versões ficam no VersionsService. */
@Injectable()
export class PagesService {
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly sites: SiteService,
    private readonly versions: VersionsService,
  ) {}

  async list(siteId: string, search?: string, limit = 50) {
    const rows = await this.db.select().from(page).where(and(eq(page.siteId, siteId), isNull(page.deletedAt)))
      .orderBy(asc(page.sortOrder), asc(page.createdAt)).limit(Math.min(limit || 50, 500));
    const views = await Promise.all(rows.map((p) => this.view(p)));
    if (!search) return views;
    const q = search.toLowerCase();
    return views.filter((v) => v.routes.some((r) => r.fullPath.includes(q)) || v.title.toLowerCase().includes(q));
  }

  async get(pageId: string) {
    const [p] = await this.db.select().from(page).where(and(eq(page.id, pageId), isNull(page.deletedAt)));
    if (!p) throw notFound('Página');
    return this.view(p);
  }

  private async view(p: typeof page.$inferSelect) {
    const routes = await this.db.select().from(pageLocale).where(and(eq(pageLocale.pageId, p.id), isNull(pageLocale.deletedAt)));
    const ids = [p.publishedVersionId, p.draftVersionId].filter(Boolean) as string[];
    const versions = ids.length ? await this.db.select().from(pageVersion).where(inArray(pageVersion.id, ids)) : [];
    const pub = versions.find((v) => v.id === p.publishedVersionId);
    const draft = versions.find((v) => v.id === p.draftVersionId);
    const titleSrc = draft ?? pub;
    const [loc] = titleSrc ? await this.db.select().from(pageVersionLocale).where(eq(pageVersionLocale.pageVersionId, titleSrc.id)).limit(1) : [];
    return {
      page: p,
      title: loc?.title ?? '',
      routes: routes.map((r) => ({ locale: r.locale, slug: r.slug, fullPath: r.fullPath, isPattern: r.isPattern, enabled: r.isEnabled })),
      published: pub ?? null,
      draft: draft ?? null,
    };
  }

  private async parentPath(pageId: string | undefined, locale: string) {
    if (!pageId) return '';
    const [pl] = await this.db.select().from(pageLocale)
      .where(and(eq(pageLocale.pageId, pageId), eq(pageLocale.locale, locale), isNull(pageLocale.deletedAt)));
    if (!pl) throw invalid('Página mãe sem URL nesse idioma');
    return pl.fullPath === '/' ? '' : pl.fullPath;
  }

  private cleanSlug(raw: string) {
    const slug = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
    if (slug && !SLUG_PATH_RE.test(slug)) throw invalid('Endereço inválido: use letras minúsculas, números, hífen e, para rotas com parâmetro, :nome');
    return slug;
  }

  private async assertFree(siteId: string, locale: string, fullPath: string, exceptPageLocaleId?: string) {
    const rows = await this.db.select({ id: pageLocale.id }).from(pageLocale)
      .where(and(eq(pageLocale.siteId, siteId), eq(pageLocale.locale, locale), eq(pageLocale.fullPath, fullPath), isNull(pageLocale.deletedAt)));
    if (rows.some((r) => r.id !== exceptPageLocaleId)) throw conflict(`Já existe uma página em ${fullPath}`);
  }

  async create(input: CreatePageInput) {
    if (!input.title?.trim()) throw invalid('Informe o título');
    const site = await this.sites.get(input.siteId);
    const locale = input.locale || site.defaultLocale;
    const slug = this.cleanSlug(input.slug);
    const fullPath = normalizePath(input.slug?.startsWith('/') ? slug : `${await this.parentPath(input.parentPageId, locale)}/${slug}`);
    await this.assertFree(input.siteId, locale, fullPath);

    const pageId = newId();
    const doc = emptyDocument(locale, input.title.trim());
    if (input.initialTree) doc.tree = input.initialTree;
    let draftVersionId = '';
    await this.db.transaction(async (tx) => {
      await tx.insert(page).values({
        id: pageId, siteId: input.siteId, parentPageId: input.parentPageId || null, pageType: input.pageType || 'INSTITUTIONAL',
        templateId: input.templateId || null, createdBy: input.actor, updatedBy: input.actor,
      });
      await tx.insert(pageLocale).values({
        id: newId(), pageId, siteId: input.siteId, locale, slug: slug.split('/').pop() ?? '', fullPath, isPattern: isPatternPath(fullPath),
      });
      draftVersionId = await this.versions.createFirstVersion(tx, KINDS.PAGE, pageId, doc, input.actor);
      await tx.insert(auditLog).values({ id: newId(), actor: input.actor, siteId: input.siteId, service: 'content', entityType: 'PAGE', entityId: pageId, action: 'CREATE', diff: { fullPath } });
    });
    return { ...(await this.get(pageId)), draftVersionId };
  }

  /**
   * Muda a URL da página num idioma. As subpáginas acompanham o novo prefixo e, se a página já foi publicada,
   * cria-se um redirect 301 do caminho antigo (para não quebrar links e SEO).
   */
  async setRoute(pageId: string, locale: string | undefined, rawSlug: string, createRedirect: boolean, actor?: string) {
    const [p] = await this.db.select().from(page).where(and(eq(page.id, pageId), isNull(page.deletedAt)));
    if (!p) throw notFound('Página');
    const site = await this.sites.get(p.siteId);
    const loc = locale || site.defaultLocale;
    const [current] = await this.db.select().from(pageLocale)
      .where(and(eq(pageLocale.pageId, pageId), eq(pageLocale.locale, loc), isNull(pageLocale.deletedAt)));
    if (!current) throw notFound('URL da página nesse idioma');
    const slug = this.cleanSlug(rawSlug);
    const fullPath = normalizePath(rawSlug.startsWith('/') ? slug : `${await this.parentPath(p.parentPageId ?? undefined, loc)}/${slug}`);
    if (fullPath === current.fullPath) return { view: await this.get(pageId), redirectId: '' };
    if (current.fullPath === '/') throw invalid('A página inicial não muda de endereço');
    await this.assertFree(p.siteId, loc, fullPath, current.id);

    let redirectId = '';
    await this.db.transaction(async (tx) => {
      const oldPath = current.fullPath;
      const descendants = await tx.select().from(pageLocale).where(and(
        eq(pageLocale.siteId, p.siteId), eq(pageLocale.locale, loc), like(pageLocale.fullPath, `${oldPath}/%`), isNull(pageLocale.deletedAt),
      ));
      const moves = [{ row: current, to: fullPath }, ...descendants.map((d) => ({ row: d, to: fullPath + d.fullPath.slice(oldPath.length) }))];
      for (const m of moves) {
        await tx.update(pageLocale).set({ fullPath: m.to, slug: m.row.id === current.id ? slug.split('/').pop() ?? '' : m.row.slug, isPattern: isPatternPath(m.to) })
          .where(eq(pageLocale.id, m.row.id));
        let rid: string | null = null;
        if (createRedirect && p.publishedVersionId && !m.row.isPattern) {
          rid = newId();
          await tx.delete(redirect).where(and(eq(redirect.siteId, p.siteId), sql`lower(${redirect.sourcePath}) = lower(${m.row.fullPath})`, eq(redirect.matchType, 'EXACT')));
          await tx.insert(redirect).values({
            id: rid, siteId: p.siteId, sourcePath: m.row.fullPath, matchType: 'EXACT', targetKind: 'PAGE', targetPageId: m.row.pageId,
            targetLocale: loc, statusCode: 301, origin: 'AUTO_SLUG_CHANGE', note: `Mudança de endereço para ${m.to}`, createdBy: actor,
          });
          if (m.row.id === current.id) redirectId = rid;
        }
        await tx.insert(pagePathHistory).values({ id: newId(), pageLocaleId: m.row.id, oldPath: m.row.fullPath, newPath: m.to, redirectId: rid });
      }
      // um redirect que apontava para o novo caminho viraria laço: desativa
      await tx.update(redirect).set({ isActive: false })
        .where(and(eq(redirect.siteId, p.siteId), sql`lower(${redirect.sourcePath}) = lower(${fullPath})`, isNull(redirect.deletedAt)));
      await tx.insert(auditLog).values({ id: newId(), actor, siteId: p.siteId, service: 'content', entityType: 'PAGE', entityId: pageId, action: 'SET_ROUTE', diff: { from: oldPath, to: fullPath } });
    });
    return { view: await this.get(pageId), redirectId };
  }

  async setActive(pageId: string, active: boolean, actor?: string) {
    await this.db.update(page).set({ isActive: active, updatedBy: actor, updatedAt: new Date(), rowVersion: sql`${page.rowVersion} + 1` }).where(eq(page.id, pageId));
    return this.get(pageId);
  }

  async softDelete(pageId: string, actor?: string) {
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx.update(page).set({ deletedAt: now, updatedBy: actor }).where(eq(page.id, pageId));
      await tx.update(pageLocale).set({ deletedAt: now }).where(eq(pageLocale.pageId, pageId));
    });
  }

  /** Caminho atual de uma página (destino de redirects do tipo PAGE). */
  async pathOf(pageId: string, locale?: string) {
    const rows = await this.db.select().from(pageLocale).where(and(eq(pageLocale.pageId, pageId), isNull(pageLocale.deletedAt)));
    return (rows.find((r) => r.locale === locale) ?? rows[0])?.fullPath ?? null;
  }
}
