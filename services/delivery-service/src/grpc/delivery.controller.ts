import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { DeliveryService } from '#application/delivery.service.js';

@Controller()
export class DeliveryGrpcController {
  constructor(private readonly service: DeliveryService) {}

  @GrpcMethod('DeliveryService', 'ResolveRoute')
  async resolveRoute(request: {
    host: string;
    path: string;
    localeHint?: string;
    previewToken?: string;
    query?: Record<string, string>;
  }) {
    const result = await this.service.resolveRoute({
      host: request.host,
      path: request.path,
      localeHint: request.localeHint,
      query: request.query ?? {},
    });
    return result.kind === 'redirect'
      ? { redirect: result.redirect }
      : { page: result.page };
  }
  @GrpcMethod('DeliveryService', 'ResolveDataSource')
  async resolveDataSource(request: {
    siteId: string;
    dataSourceId: string;
    locale?: string;
    params?: Record<string, string>;
    limit?: number;
    cursor?: string;
  }) {
    return this.service.resolveDataSource({
      dataSourceId: request.dataSourceId,
      locale: request.locale,
      params: request.params ?? {},
      limit: request.limit,
      cursor: request.cursor,
    });
  }
  @GrpcMethod('DeliveryService', 'GetSitemap')
  async sitemap(request: { host: string }) {
    return { xml: await this.service.sitemap(request.host) };
  }
  @GrpcMethod('DeliveryService', 'GetRobots')
  robots(request: { host: string }) {
    return { text: this.service.robots(request.host) };
  }
}
