import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toStruct } from '@cms/service-kit';
import { AnalyticsService } from '#application/analytics.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class AnalyticsGrpcController {
  constructor(private readonly service: AnalyticsService) {}
  @GrpcMethod('IngestService', 'IngestBatch')
  async ingest(request: any) {
    return {
      accepted: await this.service.ingest(request.siteId, request.events ?? [], request),
    };
  }
  @GrpcMethod('MetricsService', 'GetOverview')
  async overview(request: { siteId: string; range?: { from?: string; to?: string } }) {
    const to = request.range?.to ? new Date(request.range.to) : new Date();
    const from = request.range?.from
      ? new Date(request.range.from)
      : new Date(to.getTime() - 30 * 86400_000);
    return {
      overview: toStruct(
        (await this.service.overview(request.siteId, from, to)) as unknown as Record<
          string,
          unknown
        >,
      ),
    };
  }
}
