import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { conflict, invalid, newId, notFound, precondition } from '@cms/service-kit';
import { DEFAULT_THEME, resolveTheme, type ThemeTokens } from '@cms/layout-engine';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import { KINDS } from './kinds.js';
import { VersionsService } from './versions.service.js';

const { theme, themeVersion, themeToken, auditLog } = schema;
type VersionRow = typeof themeVersion.$inferSelect;
export interface ThemeView {
  theme: typeof theme.$inferSelect;
  published: VersionRow | null;
  draft: VersionRow | null;
  publishedTokens: ThemeTokens | null;
  draftTokens: ThemeTokens | null;
}

/**
 * Temas do site: cores, fontes, espaços e cantos. Um deles está em uso (is_default); as
 * versões seguem o fluxo das páginas.
 */
@Injectable()
export class ThemesService {
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly versions: VersionsService,
  ) {}

  async list(siteId: string) {
    const rows = await this.db
      .select()
      .from(theme)
      .where(and(eq(theme.siteId, siteId), isNull(theme.deletedAt)))
      .orderBy(asc(theme.createdAt));
    return this.views(rows);
  }

  async get(id: string): Promise<ThemeView> {
    const rows = await this.db
      .select()
      .from(theme)
      .where(and(eq(theme.id, id), isNull(theme.deletedAt)));
    if (!rows.length) throw notFound('Tema');
    return (await this.views(rows))[0];
  }

  private async views(rows: ThemeView['theme'][]): Promise<ThemeView[]> {
    const ids = rows
      .flatMap((row) => [row.publishedVersionId, row.draftVersionId])
      .filter((id): id is string => !!id);
    if (!ids.length)
      return rows.map((row) => ({
        theme: row,
        published: null,
        draft: null,
        publishedTokens: null,
        draftTokens: null,
      }));
    const [versions, tokens] = await Promise.all([
      this.db.select().from(themeVersion).where(inArray(themeVersion.id, ids)),
      this.db
        .select()
        .from(themeToken)
        .where(
          and(inArray(themeToken.themeVersionId, ids), eq(themeToken.mode, 'LIGHT')),
        ),
    ]);
    const versionOf = (id: string | null) =>
      versions.find((version) => version.id === id) ?? null;
    const tokensOf = (id: string | null) =>
      id
        ? resolveTheme(
            Object.fromEntries(
              tokens
                .filter((token) => token.themeVersionId === id)
                .map((token) => [token.tokenKey, token.value]),
            ),
          )
        : null;
    return rows.map((row) => ({
      theme: row,
      published: versionOf(row.publishedVersionId),
      draft: versionOf(row.draftVersionId),
      publishedTokens: tokensOf(row.publishedVersionId),
      draftTokens: tokensOf(row.draftVersionId),
    }));
  }

  /**
   * Nasce como rascunho e fora de uso. `tokens` vem de um modelo pronto ou de outro tema.
   */
  async create(
    siteId: string,
    name: string,
    tokens: Record<string, unknown> | undefined,
    actor?: string,
  ) {
    const id = newId();
    const themeName = this.cleanName(name);
    await this.db.transaction(async (transaction) => {
      await transaction
        .insert(theme)
        .values({ id, siteId, name: themeName, createdBy: actor, updatedBy: actor });
      await this.versions.createFirstVersion(
        transaction,
        KINDS.THEME,
        id,
        {
          tree: [],
          locales: {},
          translations: {},
          tokens: resolveTheme(tokens ?? DEFAULT_THEME),
        },
        actor,
      );
      await transaction.insert(auditLog).values({
        id: newId(),
        actor,
        siteId,
        service: 'content',
        entityType: 'THEME',
        entityId: id,
        action: 'CREATE',
        diff: { name: themeName },
      });
    });
    return this.get(id);
  }

  async rename(
    id: string,
    name: string,
    expectedRowVersion: number | undefined,
    actor?: string,
  ) {
    const { theme: row } = await this.get(id);
    if (expectedRowVersion != null && expectedRowVersion !== row.rowVersion)
      throw conflict('Tema alterado por outra pessoa');
    await this.db
      .update(theme)
      .set({
        name: this.cleanName(name),
        updatedAt: new Date(),
        updatedBy: actor,
        rowVersion: sql`${theme.rowVersion} + 1`,
      })
      .where(eq(theme.id, id));
  }

  /**
   * Põe o tema em uso no site. A trava nas linhas do site evita dois temas em uso ao
   * mesmo tempo.
   */
  async activate(id: string, actor?: string) {
    const { theme: row } = await this.get(id);
    await this.db.transaction(async (transaction) => {
      const locked = await transaction
        .select()
        .from(theme)
        .where(and(eq(theme.siteId, row.siteId), isNull(theme.deletedAt)))
        .orderBy(asc(theme.id))
        .for('update');
      const target = locked.find((candidate) => candidate.id === id);
      if (!target) throw notFound('Tema');
      if (!target.publishedVersionId)
        throw precondition('Publique o tema antes de usá-lo no site');
      if (target.isDefault) return;
      const change = {
        updatedAt: new Date(),
        updatedBy: actor,
        rowVersion: sql`${theme.rowVersion} + 1`,
      };
      const previous = locked
        .filter((candidate) => candidate.isDefault)
        .map((candidate) => candidate.id);
      if (previous.length)
        await transaction
          .update(theme)
          .set({ isDefault: false, ...change })
          .where(inArray(theme.id, previous));
      await transaction
        .update(theme)
        .set({ isDefault: true, ...change })
        .where(eq(theme.id, id));
      await transaction.insert(auditLog).values({
        id: newId(),
        actor,
        siteId: row.siteId,
        service: 'content',
        entityType: 'THEME',
        entityId: id,
        action: 'ACTIVATE',
        diff: { previous },
      });
    });
    return this.get(id);
  }

  async remove(id: string, actor?: string) {
    const { theme: row } = await this.get(id);
    const removed = await this.db
      .update(theme)
      .set({ deletedAt: new Date(), updatedBy: actor })
      .where(and(eq(theme.id, id), eq(theme.isDefault, false)))
      .returning({ id: theme.id });
    if (!removed.length)
      throw precondition('Este tema está em uso no site: use outro antes de excluí-lo');
    await this.db.insert(auditLog).values({
      id: newId(),
      actor,
      siteId: row.siteId,
      service: 'content',
      entityType: 'THEME',
      entityId: id,
      action: 'DELETE',
    });
  }

  private cleanName(name: string) {
    const clean = name?.trim();
    if (!clean) throw invalid('Informe o nome do tema');
    return clean.slice(0, 80);
  }
}
