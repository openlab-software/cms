import {
  ConnectorError,
  type ConnectionContext,
  type Connector,
  type ListQuery,
} from './connector.js';

interface EntityConfig {
  list?: {
    method?: string;
    path: string;
    itemsPath?: string;
    totalPath?: string;
    pagination?: {
      style: 'PAGE' | 'OFFSET';
      pageParam?: string;
      sizeParam?: string;
      offsetParam?: string;
      defaultSize?: number | string;
    };
    filterParams?: Record<string, string>;
  };
  detail?: { method?: string; path: string; itemPath?: string };
}
interface RestConfig {
  baseUrl: string;
  timeoutMs?: number;
  headers?: Record<string, string>;
  auth?: {
    type: 'none' | 'header' | 'bearer';
    header?: string;
    secret?: string;
    optional?: boolean;
  };
  entities: Record<string, EntityConfig>;
}

/** JSONPath mínimo: "$", "$.a.b" e "$.a[0].b". */
export function pick(source: unknown, path?: string): unknown {
  if (!path || path === '$') return source;
  return path
    .replace(/^\$\.?/, '')
    .split(/\.|\[(\d+)\]/)
    .filter(Boolean)
    .reduce<unknown>(
      (current, key) =>
        current == null ? undefined : (current as Record<string, unknown>)[key],
      source,
    );
}

/**
 * Conector REST genérico: lista e detalhe configuráveis por entidade, paginação por
 * página ou offset, filtros traduzidos para query string, autenticação por header. Sem
 * código por
 * fornecedor.
 */
export class GenericRestConnector implements Connector {
  readonly id = 'generic-rest';
  readonly name = 'REST genérico';
  readonly version = '1.0.0';
  readonly capabilities = ['collection.read'];
  readonly secretKeys = ['apiKey'];
  readonly configSchema = {
    type: 'object',
    required: ['baseUrl', 'entities'],
    properties: {
      baseUrl: { type: 'string', format: 'uri' },
      timeoutMs: { type: 'integer' },
      auth: { type: 'object' },
      entities: { type: 'object' },
    },
  };

  private restConfig(context: ConnectionContext) {
    const config = context.config as unknown as RestConfig;
    if (!config?.baseUrl) throw new ConnectorError('Conexão sem baseUrl', false);
    return config;
  }

  private async call(context: ConnectionContext, method: string, url: URL) {
    const config = this.restConfig(context);
    if (context.allowedHosts.length && !context.allowedHosts.includes(url.host)) {
      throw new ConnectorError(
        `Host ${url.host} fora da lista permitida da conexão`,
        false,
      );
    }
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...(config.headers ?? {}),
    };
    if (config.auth && config.auth.type !== 'none' && config.auth.secret) {
      const secret = context.secret(config.auth.secret);
      if (secret)
        headers[
          config.auth.type === 'bearer'
            ? 'authorization'
            : (config.auth.header ?? 'x-api-key')
        ] = config.auth.type === 'bearer' ? `Bearer ${secret}` : secret;
      else if (!config.auth.optional)
        throw new ConnectorError(`Segredo ${config.auth.secret} não configurado`, false);
    }
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), config.timeoutMs ?? 3000);
    try {
      const response = await fetch(url, {
        method,
        headers,
        signal: abortController.signal,
        redirect: 'error',
      });
      if (response.status === 404) return { status: 404, body: null };
      if (!response.ok)
        throw new ConnectorError(
          `HTTP ${response.status} em ${url.pathname}`,
          response.status >= 500 || response.status === 429,
        );
      return { status: response.status, body: (await response.json()) as unknown };
    } catch (error) {
      if (error instanceof ConnectorError) throw error;
      throw new ConnectorError(
        abortController.signal.aborted
          ? `Tempo esgotado chamando ${url.host}`
          : `Falha chamando ${url.host}: ${(error as Error).message}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private url(base: string, path: string) {
    return new URL(base.replace(/\/$/, '') + '/' + path.replace(/^\//, ''));
  }

  async list(context: ConnectionContext, entity: string, query: ListQuery) {
    const config = this.restConfig(context);
    const listConfig = config.entities?.[entity]?.list;
    if (!listConfig)
      throw new ConnectorError(`Entidade ${entity} sem configuração de listagem`, false);
    const url = this.url(config.baseUrl, listConfig.path);
    const filterParams = listConfig.filterParams ?? {};
    for (const filter of query.filters) {
      const paramName = filterParams[filter.field];
      if (
        paramName &&
        filter.value != null &&
        filter.value !== '' &&
        ['eq', 'contains'].includes(filter.operator)
      )
        url.searchParams.set(paramName, String(filter.value));
    }
    for (const [name, value] of Object.entries(query.params ?? {}))
      if (filterParams[name] && value) url.searchParams.set(filterParams[name], value);
    if (query.search && filterParams.search)
      url.searchParams.set(filterParams.search, query.search);
    const pagination = listConfig.pagination;
    const size = Math.max(
      1,
      Math.min(100, query.limit || Number(pagination?.defaultSize) || 20),
    );
    const page = Math.max(1, Number.parseInt(query.cursor || '1', 10) || 1);
    if (pagination?.style === 'OFFSET') {
      url.searchParams.set(pagination.offsetParam ?? 'offset', String((page - 1) * size));
      url.searchParams.set(pagination.sizeParam ?? 'limit', String(size));
    } else if (pagination) {
      url.searchParams.set(pagination.pageParam ?? 'page', String(page));
      url.searchParams.set(pagination.sizeParam ?? 'pageSize', String(size));
    }
    const { body } = await this.call(context, listConfig.method ?? 'GET', url);
    const items = pick(body, listConfig.itemsPath ?? '$.items');
    if (!Array.isArray(items))
      throw new ConnectorError(
        'Resposta da listagem não contém uma lista em itemsPath',
        false,
      );
    const total = Number(pick(body, listConfig.totalPath ?? '$.total'));
    const hasTotal = Number.isFinite(total);
    const nextCursor =
      (hasTotal ? page * size < total : items.length === size) && pagination
        ? String(page + 1)
        : undefined;
    return { items, total: hasTotal ? total : undefined, nextCursor };
  }

  async get(
    context: ConnectionContext,
    entity: string,
    key: { id?: string; slug?: string },
  ) {
    const config = this.restConfig(context);
    const detailConfig = config.entities?.[entity]?.detail;
    if (!detailConfig)
      throw new ConnectorError(`Entidade ${entity} sem configuração de detalhe`, false);
    const path = detailConfig.path.replace(
      /\{(slug|id)\}/g,
      (_, keyName: 'slug' | 'id') =>
        encodeURIComponent(key[keyName] ?? key.slug ?? key.id ?? ''),
    );
    const { status, body } = await this.call(
      context,
      detailConfig.method ?? 'GET',
      this.url(config.baseUrl, path),
    );
    return status === 404 ? null : (pick(body, detailConfig.itemPath ?? '$') ?? null);
  }

  async test(context: ConnectionContext) {
    const config = this.restConfig(context);
    const entity = Object.keys(config.entities ?? {})[0];
    if (!entity) return { ok: false, message: 'Nenhuma entidade configurada' };
    const result = await this.list(context, entity, {
      filters: [],
      params: {},
      limit: 1,
    });
    return {
      ok: true,
      message: `OK: ${result.total ?? result.items.length} registro(s) em ${entity}`,
      sample: result.items[0],
    };
  }
}
