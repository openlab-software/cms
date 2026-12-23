import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, ilike, isNull, sql } from 'drizzle-orm';
import { cached, conflict, getRedis, invalid, newId, notFound } from '@cms/service-kit';
import { normalizePath } from '#domain/routes.js';
import { DB, schema, type ContentDb } from '#infrastructure/db.js';
import { PagesService } from './pages.service.js';
import { SnapshotsService } from './snapshots.service.js';

const { redirect } = schema;
export type RedirectRow = typeof redirect.$inferSelect;
const CODES = [301, 302, 307, 308, 410];

/**
 * Redirects do site: exatos (sem diferenciar maiúsculas), por prefixo (o mais longo
 * vence) e por expressão regular (por prioridade). Destino: URL, página (segue a página
 * se ela mudar
 * de endereço) ou 410
 * (removido).
 */
@Injectable()
export class RedirectsService {
  private readonly log = new Logger(RedirectsService.name);
  constructor(
    @Inject(DB) private readonly db: ContentDb,
    private readonly pages: PagesService,
    private readonly snapshots: SnapshotsService,
  ) {}

  list(siteId: string, search?: string, limit = 200) {
    const conditions = [eq(redirect.siteId, siteId), isNull(redirect.deletedAt)];
    if (search) conditions.push(ilike(redirect.sourcePath, `%${search}%`));
    return this.db
      .select()
      .from(redirect)
      .where(and(...conditions))
      .orderBy(asc(redirect.priority), desc(redirect.createdAt))
      .limit(Math.min(limit, 1000));
  }

  async upsert(
    siteId: string,
    redirectRow: Partial<RedirectRow> & {
      sourcePath: string;
      matchType: RedirectRow['matchType'];
      targetKind: RedirectRow['targetKind'];
      statusCode: number;
    },
    actor?: string,
  ) {
    const statusCode =
      redirectRow.targetKind === 'GONE' ? 410 : Number(redirectRow.statusCode || 301);
    if (!CODES.includes(statusCode))
      throw invalid('Código deve ser 301, 302, 307, 308 ou 410');
    if (redirectRow.targetKind !== 'GONE' && statusCode === 410)
      throw invalid('410 só com destino "removido"');
    let source = (redirectRow.sourcePath ?? '').trim();
    if (redirectRow.matchType === 'REGEX') {
      try {
        new RegExp(source);
      } catch (error) {
        throw invalid(`Expressão regular inválida: ${(error as Error).message}`);
      }
      if (source.length > 300) throw invalid('Expressão longa demais');
    } else {
      if (!source.startsWith('/')) throw invalid('O caminho de origem começa com /');
      source = normalizePath(source.split('?')[0]);
    }
    if (redirectRow.targetKind === 'URL') {
      const target = (redirectRow.targetUrl ?? '').trim();
      if (!/^(https?:\/\/|\/)/.test(target))
        throw invalid('Destino deve ser um caminho (/...) ou URL http(s)');
      if (
        redirectRow.matchType === 'EXACT' &&
        target.toLowerCase() === source.toLowerCase()
      )
        throw invalid('Origem e destino iguais criam um laço');
    }
    if (redirectRow.targetKind === 'PAGE' && !redirectRow.targetPageId)
      throw invalid('Escolha a página de destino');
    const values = {
      siteId,
      sourcePath: source,
      matchType: redirectRow.matchType,
      targetKind: redirectRow.targetKind,
      targetUrl: redirectRow.targetKind === 'URL' ? redirectRow.targetUrl!.trim() : null,
      targetPageId: redirectRow.targetKind === 'PAGE' ? redirectRow.targetPageId! : null,
      statusCode,
      preserveQuery: redirectRow.preserveQuery ?? true,
      priority: redirectRow.priority ?? 100,
      isActive: redirectRow.isActive ?? true,
      note: redirectRow.note ?? null,
      updatedAt: new Date(),
      updatedBy: actor,
    };
    try {
      if (redirectRow.id) {
        const result = await this.db
          .update(redirect)
          .set(values)
          .where(and(eq(redirect.id, redirectRow.id), eq(redirect.siteId, siteId)))
          .returning();
        if (!result.length) throw notFound('Redirect');
      } else {
        await this.db
          .insert(redirect)
          .values({ id: newId(), ...values, origin: 'MANUAL', createdBy: actor });
      }
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw conflict(`Já existe um redirect exato para ${source}`);
      throw error;
    }
    this.invalidate(siteId);
    const [saved] = await this.db
      .select()
      .from(redirect)
      .where(
        and(
          eq(redirect.siteId, siteId),
          eq(redirect.sourcePath, source),
          isNull(redirect.deletedAt),
        ),
      )
      .orderBy(desc(redirect.updatedAt))
      .limit(1);
    return saved;
  }

  async remove(id: string) {
    const [deleted] = await this.db
      .update(redirect)
      .set({ deletedAt: new Date() })
      .where(eq(redirect.id, id))
      .returning();
    if (deleted) this.invalidate(deleted.siteId);
  }

  private invalidate(siteId: string) {
    getRedis()
      ?.del(`content:redirects:${siteId}`)
      .catch(() => undefined);
  }

  private async active(siteId: string) {
    const { value } = await cached(`content:redirects:${siteId}`, 30, async () => {
      const now = new Date();
      const rows = await this.db
        .select()
        .from(redirect)
        .where(
          and(
            eq(redirect.siteId, siteId),
            eq(redirect.isActive, true),
            isNull(redirect.deletedAt),
          ),
        );
      return rows.filter(
        (row) =>
          (!row.startsAt || row.startsAt <= now) && (!row.endsAt || row.endsAt > now),
      );
    });
    return value as RedirectRow[];
  }

  /** Casa um caminho com os redirects ativos. */
  async match(siteId: string, rawPath: string, queryString = '') {
    const path = normalizePath(rawPath || '/');
    const rows = await this.active(siteId);
    const lower = path.toLowerCase();
    let hit: RedirectRow | undefined = rows.find(
      (row) => row.matchType === 'EXACT' && row.sourcePath.toLowerCase() === lower,
    );
    let rest = '';
    if (!hit) {
      const prefixes = rows
        .filter(
          (row) =>
            row.matchType === 'PREFIX' &&
            (lower === row.sourcePath.toLowerCase() ||
              lower.startsWith(row.sourcePath.toLowerCase().replace(/\/$/, '') + '/')),
        )
        .sort((left, right) => right.sourcePath.length - left.sourcePath.length);
      hit = prefixes[0];
      if (hit) rest = path.slice(hit.sourcePath.replace(/\/$/, '').length);
    }
    let regexGroups: string[] = [];
    if (!hit) {
      for (const row of rows
        .filter((row) => row.matchType === 'REGEX')
        .sort((left, right) => left.priority - right.priority)) {
        try {
          const match = new RegExp(row.sourcePath, row.caseSensitive ? '' : 'i').exec(
            path,
          );
          if (match) {
            hit = row;
            regexGroups = match.slice(1);
            break;
          }
        } catch {
          /* expressão inválida salva antes da validação: ignora */
        }
      }
    }
    if (!hit) return { found: false as const };
    void this.db
      .update(redirect)
      .set({ hitCount: sql`${redirect.hitCount} + 1`, lastHitAt: new Date() })
      .where(eq(redirect.id, hit.id))
      .catch(() => undefined);
    if (hit.targetKind === 'GONE')
      return { found: true as const, location: '', statusCode: 410, redirectId: hit.id };
    let location: string | null;
    if (hit.targetKind === 'PAGE')
      location = hit.targetPageId
        ? await this.pages.pathOf(hit.targetPageId, hit.targetLocale ?? undefined)
        : null;
    else
      location = (hit.targetUrl ?? '').replace(
        /\$(\d)/g,
        (_, i: string) => regexGroups[Number(i) - 1] ?? '',
      );
    if (!location) return { found: false as const };
    if (hit.matchType === 'PREFIX' && hit.targetKind === 'URL' && rest)
      location = location.replace(/\/$/, '') + rest;
    if (hit.preserveQuery && queryString)
      location += (location.includes('?') ? '&' : '?') + queryString.replace(/^\?/, '');
    return {
      found: true as const,
      location,
      statusCode: hit.statusCode,
      redirectId: hit.id,
    };
  }

  /**
   * Simula o caminho de uma URL: redirects encadeados (até 5) e, no fim, página, 410 ou
   * 404.
   */
  async test(siteId: string, url: string) {
    let current = url.startsWith('http')
      ? new URL(url).pathname + new URL(url).search
      : url;
    const chain: string[] = [];
    let firstCode = 0;
    for (let i = 0; i < 5; i++) {
      const [path, queryString = ''] = current.split('?');
      const match = await this.match(siteId, path, queryString);
      if (!match.found) break;
      chain.push(`${match.statusCode} ${path} → ${match.location || '(removido)'}`);
      firstCode ||= match.statusCode;
      if (match.statusCode === 410)
        return { outcome: 'GONE', location: '', statusCode: 410, chain };
      if (/^https?:\/\//.test(match.location))
        return {
          outcome: 'REDIRECT',
          location: match.location,
          statusCode: match.statusCode,
          chain,
        };
      if (match.location === current) {
        chain.push('laço detectado');
        break;
      }
      current = match.location;
    }
    const page = await this.snapshots.match(siteId, current.split('?')[0]);
    if (page.found)
      return {
        outcome: chain.length ? 'REDIRECT' : 'PAGE',
        location: current,
        statusCode: chain.length ? firstCode : 200,
        chain,
      };
    return { outcome: 'NOT_FOUND', location: current, statusCode: 404, chain };
  }
}
