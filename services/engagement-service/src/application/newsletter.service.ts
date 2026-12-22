import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { env, invalid, newId } from '@cms/service-kit';
import { DB, schema, type EngagementDb } from '../infrastructure/db.js';

const { newsletterList, subscriber, subscription, consentRecord, outboxEvent } = schema;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Newsletter com dupla confirmação. No MVP não há envio de e-mail: o link de confirmação é registrado no
 * log e um evento engagement.subscription.requested vai para a outbox (um plugin de e-mail pode consumi-lo).
 */
@Injectable()
export class NewsletterService {
  private readonly log = new Logger(NewsletterService.name);
  constructor(@Inject(DB) private readonly db: EngagementDb) {}

  private async list(siteId: string, code: string) {
    const [l] = await this.db.select().from(newsletterList).where(and(eq(newsletterList.siteId, siteId), eq(newsletterList.code, code)));
    if (l) return l;
    const created = { id: newId(), siteId, code, name: code === 'newsletter' ? 'Newsletter' : code, createdBy: 'auto' };
    await this.db.insert(newsletterList).values(created).onConflictDoNothing();
    return (await this.db.select().from(newsletterList).where(and(eq(newsletterList.siteId, siteId), eq(newsletterList.code, code))))[0];
  }

  async subscribe(input: {
    siteId: string; listCode: string; email: string; name?: string; locale?: string;
    consent?: { purpose: string; granted: boolean; policyVersion: string; textShownHash: string }; utm?: Record<string, string>;
  }) {
    const email = (input.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw invalid('E-mail inválido');
    if (!input.consent?.granted) throw invalid('É preciso aceitar o recebimento de e-mails');
    const list = await this.list(input.siteId, input.listCode || 'newsletter');
    const token = randomBytes(24).toString('base64url');
    await this.db.transaction(async (tx) => {
      let [s] = await tx.select().from(subscriber).where(and(eq(subscriber.siteId, input.siteId), eq(subscriber.emailNormalized, email)));
      if (!s) {
        s = { id: newId(), siteId: input.siteId, emailNormalized: email, name: input.name ?? null, locale: input.locale ?? null, createdAt: new Date() };
        await tx.insert(subscriber).values(s);
      }
      const [current] = await tx.select().from(subscription).where(and(eq(subscription.subscriberId, s.id), eq(subscription.listId, list.id)));
      if (current?.status === 'ACTIVE') return; // resposta idêntica: não revela se o e-mail já estava inscrito
      const values = {
        status: (list.doubleOptIn ? 'PENDING' : 'ACTIVE') as 'PENDING', confirmTokenHash: sha(token),
        confirmExpiresAt: new Date(Date.now() + 48 * 3600_000), subscribedAt: new Date(), utm: input.utm ?? null,
        ...(list.doubleOptIn ? {} : { confirmedAt: new Date() }),
      };
      if (current) await tx.update(subscription).set(values).where(and(eq(subscription.subscriberId, s.id), eq(subscription.listId, list.id)));
      else await tx.insert(subscription).values({ subscriberId: s.id, listId: list.id, ...values });
      await tx.insert(consentRecord).values({
        id: newId(), siteId: input.siteId, subjectKind: 'SUBSCRIBER', subjectId: s.id, purpose: input.consent!.purpose || 'newsletter',
        granted: true, policyVersion: input.consent!.policyVersion || 'v1', textShownHash: input.consent!.textShownHash || 'n/a',
      });
      await tx.insert(outboxEvent).values({
        id: newId(), aggregateType: 'subscription', aggregateId: s.id, type: 'engagement.subscription.requested',
        payload: { siteId: input.siteId, listCode: list.code, email, confirmToken: token },
      });
    });
    const url = `${env('SITE_PUBLIC_URL', 'http://localhost:4321')}/newsletter/confirmar?token=${token}`;
    this.log.log(`Confirmação de newsletter para ${email.replace(/(.).+@/, '$1***@')}: ${url}`);
    return { status: 'PENDING_CONFIRMATION' };
  }

  async confirm(token: string) {
    const res = await this.db.update(subscription).set({ status: 'ACTIVE', confirmedAt: new Date(), confirmTokenHash: null })
      .where(and(eq(subscription.confirmTokenHash, sha(token ?? '')), eq(subscription.status, 'PENDING'))).returning();
    return { confirmed: res.length > 0 && (!res[0].confirmExpiresAt || res[0].confirmExpiresAt > new Date()) };
  }

  async listSubscribers(siteId: string, status?: string, limit = 100) {
    const rows = await this.db.select({ s: subscriber, sub: subscription }).from(subscription)
      .innerJoin(subscriber, eq(subscriber.id, subscription.subscriberId))
      .where(and(eq(subscriber.siteId, siteId), ...(status ? [eq(subscription.status, status as 'ACTIVE')] : [])))
      .orderBy(desc(subscription.subscribedAt)).limit(Math.min(limit, 500));
    return rows;
  }
}
