import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toTimestamp } from '@cms/service-kit';
import { NewsletterService } from '../application/newsletter.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class NewsletterGrpcController {
  constructor(private readonly svc: NewsletterService) {}
  @GrpcMethod('NewsletterService', 'Subscribe')
  subscribe(r: any) {
    return this.svc.subscribe({ siteId: r.siteId, listCode: r.listCode, email: r.email, name: r.name, locale: r.locale, consent: r.consent, utm: r.utm });
  }
  @GrpcMethod('NewsletterService', 'ConfirmSubscription')
  confirm(r: { token: string }) { return this.svc.confirm(r.token); }
  @GrpcMethod('NewsletterService', 'ListSubscribers')
  async list(r: { siteId: string; status?: string; page?: { limit?: number } }) {
    const rows = await this.svc.listSubscribers(r.siteId, r.status || undefined, r.page?.limit || 100);
    return {
      subscribers: rows.map(({ s, sub }) => ({ id: s.id, email: s.emailNormalized, name: s.name ?? '', status: sub.status, confirmedAt: toTimestamp(sub.confirmedAt) })),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
}
