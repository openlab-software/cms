import { ConnectorError, type ConnectionContext, type Connector, type ListQuery } from './connector.js';

interface EntityConfig {
  list?: {
    method?: string; path: string; itemsPath?: string; totalPath?: string;
    pagination?: { style: 'PAGE' | 'OFFSET'; pageParam?: string; sizeParam?: string; offsetParam?: string; defaultSize?: number | string };
    filterParams?: Record<string, string>;
  };
  detail?: { method?: string; path: string; itemPath?: string };
}
interface RestConfig {
  baseUrl: string;
  timeoutMs?: number;
  headers?: Record<string, string>;
  auth?: { type: 'none' | 'header' | 'bearer'; header?: string; secret?: string; optional?: boolean };
  entities: Record<string, EntityConfig>;
}

/** JSONPath mínimo: "$", "$.a.b" e "$.a[0].b". */
export function pick(obj: unknown, path?: string): unknown {
  if (!path || path === '$') return obj;
  return path.replace(/^\$\.?/, '').split(/\.|\[(\d+)\]/).filter(Boolean)
    .reduce<unknown>((acc, k) => (acc == null ? undefined : (acc as Record<string, unknown>)[k]), obj);
}

/**
 * Conector REST genérico: lista e detalhe configuráveis por entidade, paginação por página ou offset,
 * filtros traduzidos para query string, autenticação por header. Sem código por fornecedor.
 */
export class GenericRestConnector implements Connector {
  readonly id = 'generic-rest';
  readonly name = 'REST genérico';
  readonly version = '1.0.0';
  readonly capabilities = ['collection.read'];
  readonly secretKeys = ['apiKey'];
  readonly configSchema = {
    type: 'object', required: ['baseUrl', 'entities'],
    properties: { baseUrl: { type: 'string', format: 'uri' }, timeoutMs: { type: 'integer' }, auth: { type: 'object' }, entities: { type: 'object' } },
  };

  private cfg(ctx: ConnectionContext) {
    const c = ctx.config as unknown as RestConfig;
    if (!c?.baseUrl) throw new ConnectorError('Conexão sem baseUrl', false);
    return c;
  }

  private async call(ctx: ConnectionContext, method: string, url: URL) {
    const c = this.cfg(ctx);
    if (ctx.allowedHosts.length && !ctx.allowedHosts.includes(url.host)) {
      throw new ConnectorError(`Host ${url.host} fora da lista permitida da conexão`, false);
    }
    const headers: Record<string, string> = { accept: 'application/json', ...(c.headers ?? {}) };
    if (c.auth && c.auth.type !== 'none' && c.auth.secret) {
      const v = ctx.secret(c.auth.secret);
      if (v) headers[c.auth.type === 'bearer' ? 'authorization' : (c.auth.header ?? 'x-api-key')] = c.auth.type === 'bearer' ? `Bearer ${v}` : v;
      else if (!c.auth.optional) throw new ConnectorError(`Segredo ${c.auth.secret} não configurado`, false);
    }
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), c.timeoutMs ?? 3000);
    try {
      const res = await fetch(url, { method, headers, signal: ac.signal, redirect: 'error' });
      if (res.status === 404) return { status: 404, body: null };
      if (!res.ok) throw new ConnectorError(`HTTP ${res.status} em ${url.pathname}`, res.status >= 500 || res.status === 429);
      return { status: res.status, body: await res.json() as unknown };
    } catch (e) {
      if (e instanceof ConnectorError) throw e;
      throw new ConnectorError(ac.signal.aborted ? `Tempo esgotado chamando ${url.host}` : `Falha chamando ${url.host}: ${(e as Error).message}`);
    } finally {
      clearTimeout(t);
    }
  }

  private url(base: string, path: string) {
    return new URL(base.replace(/\/$/, '') + '/' + path.replace(/^\//, ''));
  }

  async list(ctx: ConnectionContext, entity: string, q: ListQuery) {
    const c = this.cfg(ctx);
    const e = c.entities?.[entity]?.list;
    if (!e) throw new ConnectorError(`Entidade ${entity} sem configuração de listagem`, false);
    const url = this.url(c.baseUrl, e.path);
    const fp = e.filterParams ?? {};
    for (const f of q.filters) {
      const p = fp[f.field];
      if (p && f.value != null && f.value !== '' && ['eq', 'contains'].includes(f.operator)) url.searchParams.set(p, String(f.value));
    }
    for (const [name, value] of Object.entries(q.params ?? {})) if (fp[name] && value) url.searchParams.set(fp[name], value);
    if (q.search && fp.search) url.searchParams.set(fp.search, q.search);
    const pg = e.pagination;
    const size = Math.max(1, Math.min(100, q.limit || Number(pg?.defaultSize) || 20));
    const page = Math.max(1, Number.parseInt(q.cursor || '1', 10) || 1);
    if (pg?.style === 'OFFSET') {
      url.searchParams.set(pg.offsetParam ?? 'offset', String((page - 1) * size));
      url.searchParams.set(pg.sizeParam ?? 'limit', String(size));
    } else if (pg) {
      url.searchParams.set(pg.pageParam ?? 'page', String(page));
      url.searchParams.set(pg.sizeParam ?? 'pageSize', String(size));
    }
    const { body } = await this.call(ctx, e.method ?? 'GET', url);
    const items = pick(body, e.itemsPath ?? '$.items');
    if (!Array.isArray(items)) throw new ConnectorError('Resposta da listagem não contém uma lista em itemsPath', false);
    const total = Number(pick(body, e.totalPath ?? '$.total'));
    const hasTotal = Number.isFinite(total);
    const nextCursor = (hasTotal ? page * size < total : items.length === size) && pg ? String(page + 1) : undefined;
    return { items, total: hasTotal ? total : undefined, nextCursor };
  }

  async get(ctx: ConnectionContext, entity: string, key: { id?: string; slug?: string }) {
    const c = this.cfg(ctx);
    const d = c.entities?.[entity]?.detail;
    if (!d) throw new ConnectorError(`Entidade ${entity} sem configuração de detalhe`, false);
    const path = d.path.replace(/\{(slug|id)\}/g, (_, k: 'slug' | 'id') => encodeURIComponent(key[k] ?? key.slug ?? key.id ?? ''));
    const { status, body } = await this.call(ctx, d.method ?? 'GET', this.url(c.baseUrl, path));
    return status === 404 ? null : pick(body, d.itemPath ?? '$') ?? null;
  }

  async test(ctx: ConnectionContext) {
    const c = this.cfg(ctx);
    const entity = Object.keys(c.entities ?? {})[0];
    if (!entity) return { ok: false, message: 'Nenhuma entidade configurada' };
    const r = await this.list(ctx, entity, { filters: [], params: {}, limit: 1 });
    return { ok: true, message: `OK: ${r.total ?? r.items.length} registro(s) em ${entity}`, sample: r.items[0] };
  }
}
