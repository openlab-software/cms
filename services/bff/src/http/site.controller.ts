import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { cached, fromJsonBytes, toStruct, toTimestamp } from '@cms/service-kit';
import { rpc } from '../infra/grpc.js';

const RESERVED_ROUTE = new Set(['host', 'path', 'locale', 'preview']);
const RESERVED_DS = new Set(['locale', 'limit', 'cursor']);

/** Host público da requisição (o site envia X-Forwarded-Host; chamadas diretas usam Host). */
function publicHost(req: FastifyRequest, explicit?: string) {
  return (explicit || (req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost').split(',')[0].trim();
}
async function siteByHost(host: string): Promise<string> {
  const { value } = await cached(`bff:site-by-host:${host}`, 60, async () => (await rpc.sites().ResolveSiteByHost({ hostname: host })).site.id as string);
  return value;
}

/** API pública consumida pelo site (Astro no servidor e ilhas no navegador). Sem autenticação por natureza. */
@Controller('site/v1')
export class SiteController {
  @Get('route')
  async route(@Query() q: Record<string, string>, @Req() req: FastifyRequest) {
    const query = Object.fromEntries(Object.entries(q).filter(([k]) => !RESERVED_ROUTE.has(k)).map(([k, v]) => [k, String(v)]));
    const res = await rpc.delivery().ResolveRoute({ host: publicHost(req, q.host), path: q.path || '/', localeHint: q.locale ?? '', previewToken: q.preview ?? '', query });
    if (res.redirect) return { kind: 'REDIRECT', redirect: res.redirect };
    const p = res.page;
    return {
      kind: 'PAGE',
      page: {
        statusCode: p.statusCode, pageId: p.pageId, versionId: p.versionId, locale: p.locale, snapshot: fromJsonBytes(p.snapshotJson),
        layoutCss: p.layoutCss, layoutCssHash: p.layoutCssHash, themeCssUrl: p.themeCssUrl, routeParams: p.routeParams,
        seo: fromJsonBytes(p.seoJson), alternates: fromJsonBytes(p.alternatesJson) ?? [], cacheControl: p.cacheControl, cacheTags: p.cacheTags, etag: p.etag,
      },
    };
  }

  @Get('data-sources/:id')
  async dataSource(@Param('id') id: string, @Query() q: Record<string, string>) {
    const params = Object.fromEntries(Object.entries(q).filter(([k]) => !RESERVED_DS.has(k)).map(([k, v]) => [`query.${k}`, String(v)]));
    const r = await rpc.delivery().ResolveDataSource({ siteId: '', dataSourceId: id, locale: q.locale ?? '', params, limit: Number(q.limit) || 0, cursor: q.cursor ?? '' });
    return { ...(fromJsonBytes<Record<string, unknown>>(r.resultJson) ?? {}), fromCache: r.fromCache, stale: r.stale };
  }

  @Get('sitemap.xml')
  async sitemap(@Query('host') host: string, @Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const r = await rpc.delivery().GetSitemap({ host: publicHost(req, host), part: '' });
    return reply.header('content-type', 'application/xml; charset=utf-8').send(r.xml);
  }

  @Get('robots.txt')
  async robots(@Query('host') host: string, @Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const r = await rpc.delivery().GetRobots({ host: publicHost(req, host) });
    return reply.header('content-type', 'text/plain; charset=utf-8').send(r.text);
  }

  @Post('newsletter/subscriptions')
  @HttpCode(202)
  async subscribe(@Body() b: Record<string, any>, @Req() req: FastifyRequest) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const siteId = await siteByHost(publicHost(req));
    await rpc.newsletter().Subscribe({
      siteId, listCode: b.listCode ?? 'newsletter', email: b.email, name: b.name ?? '', locale: b.locale ?? '',
      consent: b.consent ?? {}, sourcePageId: b.sourcePageId ?? '', sourceBlockId: b.sourceBlockId ?? '', utm: b.utm ?? {},
    });
    return { status: 'PENDING_CONFIRMATION' };
  }

  @Post('newsletter/confirmations')
  @HttpCode(204)
  async confirm(@Body() b: { token: string }, @Res() reply: FastifyReply) {
    const r = await rpc.newsletter().ConfirmSubscription({ token: b.token ?? '' });
    return reply.status(r.confirmed ? 204 : 410).send();
  }

  @Post('collect')
  @HttpCode(204)
  async collect(@Body() b: { events?: Record<string, unknown>[] }, @Req() req: FastifyRequest, @Headers('x-country') country?: string) {
    const siteId = await siteByHost(publicHost(req));
    const events = (b?.events ?? []).slice(0, 100).map((e) => ({
      ...e, occurredAt: toTimestamp(new Date(String(e.occurredAt ?? Date.now()))),
      props: e.props && typeof e.props === 'object' ? toStruct(e.props as Record<string, unknown>) : undefined,
    }));
    await rpc.ingest().IngestBatch({ siteId, events, country: country ?? '', region: '', city: '' });
  }
}
