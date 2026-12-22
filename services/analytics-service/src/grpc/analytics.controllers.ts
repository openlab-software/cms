import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toStruct } from '@cms/service-kit';
import { AnalyticsService } from '../application/analytics.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class AnalyticsGrpcController {
  constructor(private readonly svc: AnalyticsService) {}
  @GrpcMethod('IngestService', 'IngestBatch')
  async ingest(r: any) { return { accepted: await this.svc.ingest(r.siteId, r.events ?? [], r) }; }
  @GrpcMethod('MetricsService', 'GetOverview')
  async overview(r: { siteId: string; range?: { from?: string; to?: string } }) {
    const to = r.range?.to ? new Date(r.range.to) : new Date();
    const from = r.range?.from ? new Date(r.range.from) : new Date(to.getTime() - 30 * 86400_000);
    return { overview: toStruct(await this.svc.overview(r.siteId, from, to) as unknown as Record<string, unknown>) };
  }
}
