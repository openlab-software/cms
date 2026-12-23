import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { toTimestamp } from '@cms/service-kit';
import { NewsletterService } from '#application/newsletter.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
@Controller()
export class NewsletterGrpcController {
  constructor(private readonly service: NewsletterService) {}
  @GrpcMethod('NewsletterService', 'Subscribe')
  subscribe(request: any) {
    return this.service.subscribe({
      siteId: request.siteId,
      listCode: request.listCode,
      email: request.email,
      name: request.name,
      locale: request.locale,
      consent: request.consent,
      utm: request.utm,
    });
  }
  @GrpcMethod('NewsletterService', 'ConfirmSubscription')
  confirm(request: { token: string }) {
    return this.service.confirm(request.token);
  }
  @GrpcMethod('NewsletterService', 'ListSubscribers')
  async list(request: { siteId: string; status?: string; page?: { limit?: number } }) {
    const rows = await this.service.listSubscribers(
      request.siteId,
      request.status || undefined,
      request.page?.limit || 100,
    );
    return {
      subscribers: rows.map(({ subscriber, subscription }) => ({
        id: subscriber.id,
        email: subscriber.emailNormalized,
        name: subscriber.name ?? '',
        status: subscription.status,
        confirmedAt: toTimestamp(subscription.confirmedAt),
      })),
      pageInfo: { nextCursor: '', totalEstimate: String(rows.length) },
    };
  }
}
