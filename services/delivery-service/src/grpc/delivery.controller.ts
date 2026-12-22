import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { DeliveryService } from '../application/delivery.service.js';

@Controller()
export class DeliveryGrpcController {
  constructor(private readonly svc: DeliveryService) {}

  @GrpcMethod('DeliveryService', 'ResolveRoute')
  async resolveRoute(r: { host: string; path: string; localeHint?: string; previewToken?: string; query?: Record<string, string> }) {
    const res = await this.svc.resolveRoute({ host: r.host, path: r.path, localeHint: r.localeHint, query: r.query ?? {} });
    return res.kind === 'redirect' ? { redirect: res.redirect } : { page: res.page };
  }
  @GrpcMethod('DeliveryService', 'ResolveDataSource')
  async resolveDataSource(r: { siteId: string; dataSourceId: string; locale?: string; params?: Record<string, string>; limit?: number; cursor?: string }) {
    return this.svc.resolveDataSource({ dataSourceId: r.dataSourceId, locale: r.locale, params: r.params ?? {}, limit: r.limit, cursor: r.cursor });
  }
  @GrpcMethod('DeliveryService', 'GetSitemap')
  async sitemap(r: { host: string }) { return { xml: await this.svc.sitemap(r.host) }; }
  @GrpcMethod('DeliveryService', 'GetRobots')
  robots(r: { host: string }) { return { text: this.svc.robots(r.host) }; }
}
