import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, like, sql } from 'drizzle-orm';
import { conflict, invalid, newId, notFound } from '@cms/service-kit';
import { emptyDocument, type BlockNode } from '#domain/document.js';
import { isPatternPath, normalizePath } from '#domain/routes.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import { KINDS } from './kinds.js';
import { SiteService } from './site.service.js';
import { VersionsService } from './versions.service.js';

const {
  page,
  pageLocale,
  pageVersion,
  pageVersionLocale,
  pagePathHistory,
  redirect,
  auditLog,
} = schema;
const SLUG_PATH_RE = /^[a-z0-9:_-]+(\/[a-z0-9:_-]+)*$/;

export interface CreatePageInput {
  siteId: string;
  parentPageId?: string;
  pageType: string;
  templateId?: string;
  title: string;
  locale: string;
  slug: string;
  actor?: string;
  initialTree?: BlockNode[];
}

/**
 * Páginas: árvore do site, URLs por idioma e ciclo de vida do item. Versões ficam no
 * VersionsService.
 */
@Injectable()
export class PagesService {
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly sites: SiteService,
    private readonly versions: VersionsService,
  ) {}

  async list(siteId: string, search?: string, limit = 50) {
    const rows = await this.db
      .select()
      .from(page)
      .where(and(eq(page.siteId, siteId), isNull(page.deletedAt)))
      .orderBy(asc(page.sortOrder), asc(page.createdAt))
      .limit(Math.min(limit || 50, 500));
    const views = await Promise.all(rows.map((row) => this.view(row)));
    if (!search) return views;
    const needle = search.toLowerCase();
    return views.filter(
      (view) =>
        view.routes.some((route) => route.fullPath.includes(needle)) ||
        view.title.toLowerCase().includes(needle),
    );
  }

  async get(pageId: string) {
    const [pageRow] = await this.db
      .select()
      .from(page)
      .where(and(eq(page.id, pageId), isNull(page.deletedAt)));
    if (!pageRow) throw notFound('Página');
    return this.view(pageRow);
  }

  private async view(pageRow: typeof page.$inferSelect) {
    const routes = await this.db
      .select()
      .from(pageLocale)
      .where(and(eq(pageLocale.pageId, pageRow.id), isNull(pageLocale.deletedAt)));
    const ids = [pageRow.publishedVersionId, pageRow.draftVersionId].filter(
      Boolean,
    ) as string[];
    const versions = ids.length
      ? await this.db.select().from(pageVersion).where(inArray(pageVersion.id, ids))
      : [];
    const published = versions.find(
      (version) => version.id === pageRow.publishedVersionId,
    );
    const draft = versions.find((version) => version.id === pageRow.draftVersionId);
    const titleSource = draft ?? published;
    const [localeFields] = titleSource
      ? await this.db
          .select()
          .from(pageVersionLocale)
          .where(eq(pageVersionLocale.pageVersionId, titleSource.id))
          .limit(1)
      : [];
    return {
      page: pageRow,
      title: localeFields?.title ?? '',
      routes: routes.map((route) => ({
        locale: route.locale,
        slug: route.slug,
        fullPath: route.fullPath,
        isPattern: route.isPattern,
        enabled: route.isEnabled,
      })),
      published: published ?? null,
      draft: draft ?? null,
    };
  }

  private async parentPath(pageId: string | undefined, locale: string) {
    if (!pageId) return '';
    const [pageLocaleRow] = await this.db
      .select()
      .from(pageLocale)
      .where(
        and(
          eq(pageLocale.pageId, pageId),
          eq(pageLocale.locale, locale),
          isNull(pageLocale.deletedAt),
        ),
      );
    if (!pageLocaleRow) throw invalid('Página mãe sem URL nesse idioma');
    return pageLocaleRow.fullPath === '/' ? '' : pageLocaleRow.fullPath;
  }

  private cleanSlug(raw: string) {
    const slug = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
    if (slug && !SLUG_PATH_RE.test(slug))
      throw invalid(
        'Endereço inválido: use letras minúsculas, números, hífen e, para rotas com ' +
          'parâmetro, :nome',
      );
    return slug;
  }

  private async assertFree(
    siteId: string,
    locale: string,
    fullPath: string,
    exceptPageLocaleId?: string,
  ) {
    const rows = await this.db
      .select({ id: pageLocale.id })
      .from(pageLocale)
      .where(
        and(
          eq(pageLocale.siteId, siteId),
          eq(pageLocale.locale, locale),
          eq(pageLocale.fullPath, fullPath),
          isNull(pageLocale.deletedAt),
        ),
      );
    if (rows.some((row) => row.id !== exceptPageLocaleId))
      throw conflict(`Já existe uma página em ${fullPath}`);
  }

  async create(input: CreatePageInput) {
    if (!input.title?.trim()) throw invalid('Informe o título');
    const site = await this.sites.get(input.siteId);
    const locale = input.locale || site.defaultLocale;
    const slug = this.cleanSlug(input.slug);
    const fullPath = normalizePath(
      input.slug?.startsWith('/')
        ? slug
        : `${await this.parentPath(input.parentPageId, locale)}/${slug}`,
    );
    await this.assertFree(input.siteId, locale, fullPath);

    const pageId = newId();
    const doc = emptyDocument(locale, input.title.trim());
    if (input.initialTree) doc.tree = input.initialTree;
    let draftVersionId = '';
    await this.db.transaction(async (transaction) => {
      await transaction.insert(page).values({
        id: pageId,
        siteId: input.siteId,
        parentPageId: input.parentPageId || null,
        pageType: input.pageType || 'INSTITUTIONAL',
        templateId: input.templateId || null,
        createdBy: input.actor,
        updatedBy: input.actor,
      });
      await transaction.insert(pageLocale).values({
        id: newId(),
        pageId,
        siteId: input.siteId,
        locale,
        slug: slug.split('/').pop() ?? '',
        fullPath,
        isPattern: isPatternPath(fullPath),
      });
      draftVersionId = await this.versions.createFirstVersion(
        transaction,
        KINDS.PAGE,
        pageId,
        doc,
        input.actor,
      );
      await transaction.insert(auditLog).values({
        id: newId(),
        actor: input.actor,
        siteId: input.siteId,
        service: 'content',
        entityType: 'PAGE',
        entityId: pageId,
        action: 'CREATE',
        diff: { fullPath },
      });
    });
    return { ...(await this.get(pageId)), draftVersionId };
  }

  /**
   * Muda a URL da página num idioma. As subpáginas acompanham o novo prefixo e, se a
   * página já foi publicada, cria-se um redirect 301 do caminho antigo (para não quebrar
   * links e SEO).
   */
  async setRoute(
    pageId: string,
    locale: string | undefined,
    rawSlug: string,
    createRedirect: boolean,
    actor?: string,
  ) {
    const [pageRow] = await this.db
      .select()
      .from(page)
      .where(and(eq(page.id, pageId), isNull(page.deletedAt)));
    if (!pageRow) throw notFound('Página');
    const site = await this.sites.get(pageRow.siteId);
    const targetLocale = locale || site.defaultLocale;
    const [current] = await this.db
      .select()
      .from(pageLocale)
      .where(
        and(
          eq(pageLocale.pageId, pageId),
          eq(pageLocale.locale, targetLocale),
          isNull(pageLocale.deletedAt),
        ),
      );
    if (!current) throw notFound('URL da página nesse idioma');
    const slug = this.cleanSlug(rawSlug);
    const fullPath = normalizePath(
      rawSlug.startsWith('/')
        ? slug
        : `${await this.parentPath(pageRow.parentPageId ?? undefined, targetLocale)}/` +
            slug,
    );
    if (fullPath === current.fullPath)
      return { view: await this.get(pageId), redirectId: '' };
    if (current.fullPath === '/') throw invalid('A página inicial não muda de endereço');
    await this.assertFree(pageRow.siteId, targetLocale, fullPath, current.id);

    let redirectId = '';
    await this.db.transaction(async (transaction) => {
      const oldPath = current.fullPath;
      const descendants = await transaction
        .select()
        .from(pageLocale)
        .where(
          and(
            eq(pageLocale.siteId, pageRow.siteId),
            eq(pageLocale.locale, targetLocale),
            like(pageLocale.fullPath, `${oldPath}/%`),
            isNull(pageLocale.deletedAt),
          ),
        );
      const moves = [
        { row: current, to: fullPath },
        ...descendants.map((descendant) => ({
          row: descendant,
          to: fullPath + descendant.fullPath.slice(oldPath.length),
        })),
      ];
      for (const move of moves) {
        await transaction
          .update(pageLocale)
          .set({
            fullPath: move.to,
            slug:
              move.row.id === current.id ? (slug.split('/').pop() ?? '') : move.row.slug,
            isPattern: isPatternPath(move.to),
          })
          .where(eq(pageLocale.id, move.row.id));
        let createdRedirectId: string | null = null;
        if (createRedirect && pageRow.publishedVersionId && !move.row.isPattern) {
          createdRedirectId = newId();
          await transaction
            .delete(redirect)
            .where(
              and(
                eq(redirect.siteId, pageRow.siteId),
                sql`lower(${redirect.sourcePath}) = lower(${move.row.fullPath})`,
                eq(redirect.matchType, 'EXACT'),
              ),
            );
          await transaction.insert(redirect).values({
            id: createdRedirectId,
            siteId: pageRow.siteId,
            sourcePath: move.row.fullPath,
            matchType: 'EXACT',
            targetKind: 'PAGE',
            targetPageId: move.row.pageId,
            targetLocale,
            statusCode: 301,
            origin: 'AUTO_SLUG_CHANGE',
            note: `Mudança de endereço para ${move.to}`,
            createdBy: actor,
          });
          if (move.row.id === current.id) redirectId = createdRedirectId;
        }
        await transaction.insert(pagePathHistory).values({
          id: newId(),
          pageLocaleId: move.row.id,
          oldPath: move.row.fullPath,
          newPath: move.to,
          redirectId: createdRedirectId,
        });
      }
      // um redirect que apontava para o novo caminho viraria laço: desativa
      await transaction
        .update(redirect)
        .set({ isActive: false })
        .where(
          and(
            eq(redirect.siteId, pageRow.siteId),
            sql`lower(${redirect.sourcePath}) = lower(${fullPath})`,
            isNull(redirect.deletedAt),
          ),
        );
      await transaction.insert(auditLog).values({
        id: newId(),
        actor,
        siteId: pageRow.siteId,
        service: 'content',
        entityType: 'PAGE',
        entityId: pageId,
        action: 'SET_ROUTE',
        diff: { from: oldPath, to: fullPath },
      });
    });
    return { view: await this.get(pageId), redirectId };
  }

  async setActive(pageId: string, active: boolean, actor?: string) {
    await this.db
      .update(page)
      .set({
        isActive: active,
        updatedBy: actor,
        updatedAt: new Date(),
        rowVersion: sql`${page.rowVersion} + 1`,
      })
      .where(eq(page.id, pageId));
    return this.get(pageId);
  }

  async softDelete(pageId: string, actor?: string) {
    const now = new Date();
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(page)
        .set({ deletedAt: now, updatedBy: actor })
        .where(eq(page.id, pageId));
      await transaction
        .update(pageLocale)
        .set({ deletedAt: now })
        .where(eq(pageLocale.pageId, pageId));
    });
  }

  /** Caminho atual de uma página (destino de redirects do tipo PAGE). */
  async pathOf(pageId: string, locale?: string) {
    const rows = await this.db
      .select()
      .from(pageLocale)
      .where(and(eq(pageLocale.pageId, pageId), isNull(pageLocale.deletedAt)));
    return (rows.find((row) => row.locale === locale) ?? rows[0])?.fullPath ?? null;
  }
}
