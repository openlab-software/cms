import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  cached,
  fromJsonBytes,
  fromStruct,
  getRedis,
  toStruct,
  toTimestamp,
} from '@cms/service-kit';
import { Access } from '#infra/access.js';
import { rpc } from '#infra/grpc.js';

const RESERVED_ROUTE = new Set(['host', 'path', 'locale', 'preview']);
const RESERVED_DATA_SOURCE = new Set(['locale', 'limit', 'cursor']);

/**
 * Host público da requisição (o site envia X-Forwarded-Host; chamadas diretas usam Host).
 */
function publicHost(request: FastifyRequest, explicit?: string) {
  return (
    explicit ||
    (request.headers['x-forwarded-host'] as string) ||
    request.headers.host ||
    'localhost'
  )
    .split(',')[0]
    .trim();
}
async function siteByHost(host: string): Promise<string> {
  const { value } = await cached(
    `bff:site-by-host:${host}`,
    60,
    async () =>
      (await rpc.sites().ResolveSiteByHost({ hostname: host })).site.id as string,
  );
  return value;
}

const PLUGIN_CALLS_PER_MINUTE = 30;
/** Freio contra robôs nos formulários. Sem Redis, o site continua atendendo. */
async function limitVisitor(request: FastifyRequest, pluginId: string) {
  const address = String(request.headers['x-client-address'] ?? request.ip);
  const minute = Math.floor(Date.now() / 60_000);
  const key = `bff:plugin-calls:${pluginId}:${address}:${minute}`;
  const redis = getRedis();
  const calls = await redis?.incr(key).catch(() => 0);
  if (calls === 1) await redis?.expire(key, 60).catch(() => undefined);
  if ((calls ?? 0) > PLUGIN_CALLS_PER_MINUTE)
    throw new HttpException('Muitas tentativas. Espere um minuto e tente de novo.', 429);
}

/**
 * API pública consumida pelo site (Astro no servidor e ilhas no navegador). Sem
 * autenticação por natureza.
 */
@Controller('site/v1')
@Access('PUBLIC')
export class SiteController {
  @Get('route')
  async route(
    @Query() queryParams: Record<string, string>,
    @Req() request: FastifyRequest,
  ) {
    const query = Object.fromEntries(
      Object.entries(queryParams)
        .filter(([name]) => !RESERVED_ROUTE.has(name))
        .map(([name, value]) => [name, String(value)]),
    );
    const resolved = await rpc.delivery().ResolveRoute({
      host: publicHost(request, queryParams.host),
      path: queryParams.path || '/',
      localeHint: queryParams.locale ?? '',
      previewToken: queryParams.preview ?? '',
      query,
    });
    if (resolved.redirect) return { kind: 'REDIRECT', redirect: resolved.redirect };
    const page = resolved.page;
    return {
      kind: 'PAGE',
      page: {
        statusCode: page.statusCode,
        pageId: page.pageId,
        versionId: page.versionId,
        locale: page.locale,
        snapshot: fromJsonBytes(page.snapshotJson),
        layoutCss: page.layoutCss,
        layoutCssHash: page.layoutCssHash,
        themeCssUrl: page.themeCssUrl,
        themeCss: page.themeCss,
        routeParams: page.routeParams,
        seo: fromJsonBytes(page.seoJson),
        alternates: fromJsonBytes(page.alternatesJson) ?? [],
        cacheControl: page.cacheControl,
        cacheTags: page.cacheTags,
        etag: page.etag,
      },
    };
  }

  @Get('data-sources/:id')
  async dataSource(
    @Param('id') id: string,
    @Query() queryParams: Record<string, string>,
  ) {
    const params = Object.fromEntries(
      Object.entries(queryParams)
        .filter(([name]) => !RESERVED_DATA_SOURCE.has(name))
        .map(([name, value]) => [`query.${name}`, String(value)]),
    );
    const response = await rpc.delivery().ResolveDataSource({
      siteId: '',
      dataSourceId: id,
      locale: queryParams.locale ?? '',
      params,
      limit: Number(queryParams.limit) || 0,
      cursor: queryParams.cursor ?? '',
    });
    return {
      ...(fromJsonBytes<Record<string, unknown>>(response.resultJson) ?? {}),
      fromCache: response.fromCache,
      stale: response.stale,
    };
  }

  @Get('sitemap.xml')
  async sitemap(
    @Query('host') host: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const response = await rpc
      .delivery()
      .GetSitemap({ host: publicHost(request, host), part: '' });
    return reply
      .header('content-type', 'application/xml; charset=utf-8')
      .send(response.xml);
  }

  @Get('robots.txt')
  async robots(
    @Query('host') host: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const response = await rpc.delivery().GetRobots({ host: publicHost(request, host) });
    return reply.header('content-type', 'text/plain; charset=utf-8').send(response.text);
  }

  /** Ações que um plugin abre aos visitantes: reservas, pedidos, inscrições. */
  @Post('plugins/:pluginId/actions/:action')
  @HttpCode(200)
  async pluginAction(
    @Param('pluginId') pluginId: string,
    @Param('action') action: string,
    @Body() body: { input?: Record<string, unknown> },
    @Req() request: FastifyRequest,
  ) {
    await limitVisitor(request, pluginId);
    const siteId = await siteByHost(publicHost(request));
    const { output } = await rpc
      .plugins()
      .InvokePublicAction(
        { siteId, pluginId, action, input: toStruct(body?.input ?? {}) },
        { deadlineMs: 9000 },
      );
    return { output: fromStruct(output) };
  }

  @Post('collect')
  @HttpCode(204)
  async collect(
    @Body() body: { events?: Record<string, unknown>[] },
    @Req() request: FastifyRequest,
    @Headers('x-country') country?: string,
  ) {
    const siteId = await siteByHost(publicHost(request));
    const events = (body?.events ?? []).slice(0, 100).map((event) => ({
      ...event,
      occurredAt: toTimestamp(new Date(String(event.occurredAt ?? Date.now()))),
      props:
        event.props && typeof event.props === 'object'
          ? toStruct(event.props as Record<string, unknown>)
          : undefined,
    }));
    await rpc
      .ingest()
      .IngestBatch({ siteId, events, country: country ?? '', region: '', city: '' });
  }
}
