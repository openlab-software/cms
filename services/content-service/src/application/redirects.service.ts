import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, ilike, isNull, sql } from 'drizzle-orm';
import { cached, conflict, getRedis, invalid, newId, notFound } from '@cms/service-kit';
import { normalizePath } from '../domain/routes.js';
import { DB, schema, type ContentDb } from '../infrastructure/db.js';
import { PagesService } from './pages.service.js';
import { SnapshotsService } from './snapshots.service.js';

const { redirect } = schema;
export type RedirectRow = typeof redirect.$inferSelect;
const CODES = [301, 302, 307, 308, 410];

/**
 * Redirects do site: exatos (sem diferenciar maiúsculas), por prefixo (o mais longo vence) e por expressão regular
 * (por prioridade). Destino: URL, página (segue a página se ela mudar de endereço) ou 410 (removido).
 */
@Injectable()
export class RedirectsService {
  private readonly log = new Logger(RedirectsService.name);
  constructor(@Inject(DB) private readonly db: ContentDb, private readonly pages: PagesService, private readonly snapshots: SnapshotsService) {}

  list(siteId: string, search?: string, limit = 200) {
    const conds = [eq(redirect.siteId, siteId), isNull(redirect.deletedAt)];
    if (search) conds.push(ilike(redirect.sourcePath, `%${search}%`));
    return this.db.select().from(redirect).where(and(...conds)).orderBy(asc(redirect.priority), desc(redirect.createdAt)).limit(Math.min(limit, 1000));
  }

  async upsert(siteId: string, r: Partial<RedirectRow> & { sourcePath: string; matchType: RedirectRow['matchType']; targetKind: RedirectRow['targetKind']; statusCode: number }, actor?: string) {
    const statusCode = r.targetKind === 'GONE' ? 410 : Number(r.statusCode || 301);
    if (!CODES.includes(statusCode)) throw invalid('Código deve ser 301, 302, 307, 308 ou 410');
    if (r.targetKind !== 'GONE' && statusCode === 410) throw invalid('410 só com destino "removido"');
    let source = (r.sourcePath ?? '').trim();
    if (r.matchType === 'REGEX') {
      try { new RegExp(source); } catch (e) { throw invalid(`Expressão regular inválida: ${(e as Error).message}`); }
      if (source.length > 300) throw invalid('Expressão longa demais');
    } else {
      if (!source.startsWith('/')) throw invalid('O caminho de origem começa com /');
      source = normalizePath(source.split('?')[0]);
    }
    if (r.targetKind === 'URL') {
      const t = (r.targetUrl ?? '').trim();
      if (!/^(https?:\/\/|\/)/.test(t)) throw invalid('Destino deve ser um caminho (/...) ou URL http(s)');
      if (r.matchType === 'EXACT' && t.toLowerCase() === source.toLowerCase()) throw invalid('Origem e destino iguais criam um laço');
    }
    if (r.targetKind === 'PAGE' && !r.targetPageId) throw invalid('Escolha a página de destino');
    const values = {
      siteId, sourcePath: source, matchType: r.matchType, targetKind: r.targetKind,
      targetUrl: r.targetKind === 'URL' ? r.targetUrl!.trim() : null, targetPageId: r.targetKind === 'PAGE' ? r.targetPageId! : null,
      statusCode, preserveQuery: r.preserveQuery ?? true, priority: r.priority ?? 100, isActive: r.isActive ?? true,
      note: r.note ?? null, updatedAt: new Date(), updatedBy: actor,
    };
    try {
      if (r.id) {
        const res = await this.db.update(redirect).set(values).where(and(eq(redirect.id, r.id), eq(redirect.siteId, siteId))).returning();
        if (!res.length) throw notFound('Redirect');
      } else {
        await this.db.insert(redirect).values({ id: newId(), ...values, origin: 'MANUAL', createdBy: actor });
      }
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw conflict(`Já existe um redirect exato para ${source}`);
      throw e;
    }
    this.invalidate(siteId);
    const [saved] = await this.db.select().from(redirect).where(and(eq(redirect.siteId, siteId), eq(redirect.sourcePath, source), isNull(redirect.deletedAt))).orderBy(desc(redirect.updatedAt)).limit(1);
    return saved;
  }

  async remove(id: string) {
    const [r] = await this.db.update(redirect).set({ deletedAt: new Date() }).where(eq(redirect.id, id)).returning();
    if (r) this.invalidate(r.siteId);
  }

  private invalidate(siteId: string) {
    getRedis()?.del(`content:redirects:${siteId}`).catch(() => undefined);
  }

  private async active(siteId: string) {
    const { value } = await cached(`content:redirects:${siteId}`, 30, async () => {
      const now = new Date();
      const rows = await this.db.select().from(redirect).where(and(eq(redirect.siteId, siteId), eq(redirect.isActive, true), isNull(redirect.deletedAt)));
      return rows.filter((r) => (!r.startsAt || r.startsAt <= now) && (!r.endsAt || r.endsAt > now));
    });
    return value as RedirectRow[];
  }

  /** Casa um caminho com os redirects ativos. */
  async match(siteId: string, rawPath: string, queryString = '') {
    const path = normalizePath(rawPath || '/');
    const rows = await this.active(siteId);
    const lower = path.toLowerCase();
    let hit: RedirectRow | undefined = rows.find((r) => r.matchType === 'EXACT' && r.sourcePath.toLowerCase() === lower);
    let rest = '';
    if (!hit) {
      const prefixes = rows.filter((r) => r.matchType === 'PREFIX' && (lower === r.sourcePath.toLowerCase() || lower.startsWith(r.sourcePath.toLowerCase().replace(/\/$/, '') + '/')))
        .sort((a, b) => b.sourcePath.length - a.sourcePath.length);
      hit = prefixes[0];
      if (hit) rest = path.slice(hit.sourcePath.replace(/\/$/, '').length);
    }
    let regexGroups: string[] = [];
    if (!hit) {
      for (const r of rows.filter((x) => x.matchType === 'REGEX').sort((a, b) => a.priority - b.priority)) {
        try {
          const m = new RegExp(r.sourcePath, r.caseSensitive ? '' : 'i').exec(path);
          if (m) { hit = r; regexGroups = m.slice(1); break; }
        } catch { /* expressão inválida salva antes da validação: ignora */ }
      }
    }
    if (!hit) return { found: false as const };
    void this.db.update(redirect).set({ hitCount: sql`${redirect.hitCount} + 1`, lastHitAt: new Date() }).where(eq(redirect.id, hit.id)).catch(() => undefined);
    if (hit.targetKind === 'GONE') return { found: true as const, location: '', statusCode: 410, redirectId: hit.id };
    let location: string | null;
    if (hit.targetKind === 'PAGE') location = hit.targetPageId ? await this.pages.pathOf(hit.targetPageId, hit.targetLocale ?? undefined) : null;
    else location = (hit.targetUrl ?? '').replace(/\$(\d)/g, (_, i: string) => regexGroups[Number(i) - 1] ?? '');
    if (!location) return { found: false as const };
    if (hit.matchType === 'PREFIX' && hit.targetKind === 'URL' && rest) location = location.replace(/\/$/, '') + rest;
    if (hit.preserveQuery && queryString) location += (location.includes('?') ? '&' : '?') + queryString.replace(/^\?/, '');
    return { found: true as const, location, statusCode: hit.statusCode, redirectId: hit.id };
  }

  /** Simula o caminho de uma URL: redirects encadeados (até 5) e, no fim, página, 410 ou 404. */
  async test(siteId: string, url: string) {
    let current = url.startsWith('http') ? new URL(url).pathname + new URL(url).search : url;
    const chain: string[] = [];
    let firstCode = 0;
    for (let i = 0; i < 5; i++) {
      const [p, q = ''] = current.split('?');
      const m = await this.match(siteId, p, q);
      if (!m.found) break;
      chain.push(`${m.statusCode} ${p} → ${m.location || '(removido)'}`);
      firstCode ||= m.statusCode;
      if (m.statusCode === 410) return { outcome: 'GONE', location: '', statusCode: 410, chain };
      if (/^https?:\/\//.test(m.location)) return { outcome: 'REDIRECT', location: m.location, statusCode: m.statusCode, chain };
      if (m.location === current) { chain.push('laço detectado'); break; }
      current = m.location;
    }
    const page = await this.snapshots.match(siteId, current.split('?')[0]);
    if (page.found) return { outcome: chain.length ? 'REDIRECT' : 'PAGE', location: current, statusCode: chain.length ? firstCode : 200, chain };
    return { outcome: 'NOT_FOUND', location: current, statusCode: 404, chain };
  }
}
