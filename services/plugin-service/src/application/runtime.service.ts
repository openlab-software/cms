import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { Kafka, logLevel, type Consumer } from 'kafkajs';
import sanitizeHtml from 'sanitize-html';
import {
  envList, fromStruct, grpcClientAt, GrpcStatus, invalid, isGrpcError, newId, notFound, precondition, rpcError, toStruct,
  type GrpcClient,
} from '@cms/service-kit';
import { DB, schema, type PluginDb } from '../infrastructure/db.js';
import type { Manifest } from './registry.js';

const { installation, installationResource, pluginPackage } = schema;
type InstallationRow = typeof installation.$inferSelect;

/** HTML permitido em blocos renderizados por backends de plugins: conteúdo, sem script, estilo inline ou eventos. */
const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: ['section', 'article', 'header', 'footer', 'div', 'span', 'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'b', 'i',
    'small', 'time', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr', 'blockquote', 'code'],
  allowedAttributes: { '*': ['class', 'id', 'title', 'aria-label', 'data-track'], a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height', 'loading'], time: ['datetime'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }) },
};

/**
 * Fala com os backends dos plugins (cms.plugin.v1.PluginRuntimeService): confere a identidade na instalação,
 * avisa o ciclo de vida, repassa ações do admin, pede HTML de blocos e entrega eventos do Kafka.
 * O core nunca executa código do plugin no próprio processo: tudo passa por gRPC, com prazo curto.
 */
@Injectable()
export class RuntimeService implements OnModuleDestroy {
  private readonly log = new Logger(RuntimeService.name);
  private consumer?: Consumer;

  constructor(@Inject(DB) private readonly db: PluginDb) {}

  client(url: string): GrpcClient {
    if (!/^[a-zA-Z0-9.-]+:\d{2,5}$/.test(url)) throw invalid('Endereço do backend deve ser host:porta');
    return grpcClientAt('cms.plugin.v1.PluginRuntimeService', url);
  }

  private timeout(m: Manifest) { return Number(m.backend?.timeoutMs ?? 2000); }

  /** Confere se o endereço responde e se é mesmo este plugin, nesta versão. */
  async verify(url: string, m: Manifest) {
    let res;
    try {
      res = await this.client(url).Describe({}, { deadlineMs: Math.max(3000, this.timeout(m)) });
    } catch (e) {
      throw precondition(`Backend do plugin não respondeu em ${url}: ${isGrpcError(e) ? e.details : (e as Error).message}`);
    }
    const remote = fromStruct(res.manifest) as Manifest;
    if (remote.id !== m.id || remote.version !== m.version) {
      throw precondition(`O backend em ${url} é ${remote.id}@${remote.version}, esperado ${m.id}@${m.version}`);
    }
  }

  private instMsg(i: InstallationRow) {
    return {
      id: i.id, siteId: i.siteId, pluginId: i.pluginId, version: i.version, status: i.status, settings: toStruct(i.settings as Record<string, unknown>),
      grantedPermissions: i.grantedPermissions, lastError: i.lastError ?? '', backendUrl: i.backendUrl ?? '', backendStatus: '',
    };
  }

  async lifecycle(i: InstallationRow, m: Manifest, operation: string, fromVersion = '') {
    if (!m.backend || !i.backendUrl) return;
    const r = await this.client(i.backendUrl).OnLifecycle({ operation, installation: this.instMsg(i), fromVersion }, { deadlineMs: 10_000 });
    if (!r.ok) throw precondition(`O plugin recusou ${operation}: ${r.message || 'sem motivo'}`);
  }

  private async manifestOf(i: InstallationRow): Promise<Manifest> {
    const [p] = await this.db.select().from(pluginPackage).where(and(eq(pluginPackage.id, i.pluginId), eq(pluginPackage.version, i.version)));
    if (!p) throw notFound('Pacote do plugin');
    return p.manifest as Manifest;
  }

  private async active(installationId: string) {
    const [i] = await this.db.select().from(installation).where(eq(installation.id, installationId));
    if (!i) throw notFound('Instalação');
    if (i.status !== 'ACTIVE') throw precondition(`Plugin ${i.status === 'DISABLED' ? 'desativado' : `em ${i.status}`}`);
    if (!i.backendUrl) throw precondition('Este plugin não tem backend');
    return i;
  }

  /** Ação disparada pelo admin. Só as declaradas no manifesto (contributes.actions) passam. */
  async invokeAction(installationId: string, action: string, input: Record<string, unknown>, actor?: string) {
    const i = await this.active(installationId);
    const m = await this.manifestOf(i);
    if (!(m.contributes?.actions ?? []).some((a: Manifest) => a.key === action)) throw invalid(`Ação ${action} não declarada pelo plugin`);
    try {
      const r = await this.client(i.backendUrl!).HandleAction(
        { installationId: i.id, action, input: toStruct({ ...input, __actor: actor ?? 'admin' }) }, { deadlineMs: Math.max(5000, this.timeout(m)) },
      );
      return fromStruct(r.output);
    } catch (e) {
      throw rpcError(GrpcStatus.UNAVAILABLE, `Backend do plugin falhou: ${isGrpcError(e) ? e.details : (e as Error).message}`);
    }
  }

  /** HTML de um bloco renderizado pelo backend do plugin dono do tipo de bloco, já sanitizado. */
  async renderBlock(siteId: string, blockType: string, props: Record<string, unknown>, data: unknown, locale: string) {
    const rows = await this.db.select({ i: installation }).from(installationResource)
      .innerJoin(installation, eq(installation.id, installationResource.installationId))
      .where(and(eq(installation.siteId, siteId), eq(installationResource.resourceKind, 'BLOCK_TYPE'), eq(installationResource.resourceId, blockType)));
    const i = rows[0]?.i;
    if (!i || i.status !== 'ACTIVE' || !i.backendUrl) return '';
    const m = await this.manifestOf(i);
    try {
      const r = await this.client(i.backendUrl).HandleAction({
        installationId: i.id, action: 'render-block', input: toStruct({ blockType, props, data: data ?? null, locale, siteId }),
      }, { deadlineMs: this.timeout(m) });
      return sanitizeHtml(String(fromStruct(r.output).html ?? ''), SANITIZE);
    } catch (e) {
      this.log.warn(`render-block ${blockType}: ${isGrpcError(e) ? e.details : (e as Error).message}`);
      return '';
    }
  }

  async backendStatus(i: InstallationRow): Promise<'UP' | 'DOWN' | 'NONE'> {
    if (!i.backendUrl) return 'NONE';
    try { await this.client(i.backendUrl).Describe({}, { deadlineMs: 1500 }); return 'UP'; } catch { return 'DOWN'; }
  }

  /* ---------------- eventos: Kafka → HandleEvent ---------------- */

  /**
   * Consome os tópicos de eventos do core e entrega a cada instalação ativa cujas assinaturas (eventSubscriptions)
   * casem com o tipo e cujo site seja o do evento. Entrega pelo menos uma vez, com até 3 tentativas por plugin;
   * o backend deve ser idempotente pelo id do evento.
   */
  async startEventConsumer() {
    const brokers = envList('KAFKA_BROKERS');
    if (!brokers.length) { this.log.warn('KAFKA_BROKERS vazio: eventos para plugins desligados'); return; }
    const topics = envList('PLUGIN_EVENT_TOPICS', 'cms.content.events,cms.catalog.events,cms.engagement.events,cms.media.events');
    const kafka = new Kafka({ clientId: 'plugin-service', brokers, logLevel: logLevel.NOTHING, retry: { retries: 5 } });
    const consumer = kafka.consumer({ groupId: 'plugin-service-events' });
    this.consumer = consumer;
    for (let attempt = 1; ; attempt++) {
      try {
        await consumer.connect();
        await consumer.subscribe({ topics, fromBeginning: false });
        break;
      } catch (e) {
        if (attempt % 10 === 1) this.log.warn(`Kafka indisponível para eventos de plugins (tentativa ${attempt}): ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, Math.min(30_000, 2000 * attempt)));
      }
    }
    await consumer.run({
      eachMessage: async ({ topic, message }) => {
        try {
          const evt = JSON.parse(message.value?.toString() ?? '{}') as { id: string; type: string; occurredAt: string; aggregateId: string; payload: Record<string, unknown> };
          await this.dispatch(topic, evt);
        } catch (e) {
          this.log.error(`Evento ignorado (${topic}): ${(e as Error).message}`);
        }
      },
    });
    this.log.log(`Entregando eventos de ${topics.join(', ')} aos plugins`);
  }

  private async dispatch(topic: string, evt: { id: string; type: string; occurredAt: string; aggregateId: string; payload: Record<string, unknown> }) {
    const siteId = String(evt.payload?.siteId ?? '');
    if (!siteId || !evt.type) return;
    const installs = await this.db.select().from(installation)
      .where(and(eq(installation.siteId, siteId), inArray(installation.status, ['ACTIVE'])));
    for (const i of installs) {
      if (!i.backendUrl) continue;
      const m = await this.manifestOf(i);
      if (!(i.grantedPermissions ?? []).includes('events:subscribe')) continue;
      for (const sub of m.contributes?.eventSubscriptions ?? []) {
        if (!(sub.eventTypes as string[]).some((t) => t === evt.type || (t.endsWith('.*') && evt.type.startsWith(t.slice(0, -1))))) continue;
        const cloudEvent = {
          specversion: '1.0', id: evt.id ?? newId(), source: `cms/${topic}`, type: evt.type, time: evt.occurredAt ?? new Date().toISOString(),
          subject: evt.aggregateId, data: { ...evt.payload, action: sub.action },
        };
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await this.client(i.backendUrl).HandleEvent({ installationId: i.id, cloudEvent: toStruct(cloudEvent) }, { deadlineMs: this.timeout(m) });
            break;
          } catch (e) {
            if (attempt === 3) this.log.warn(`Evento ${evt.type} não entregue a ${i.pluginId}: ${isGrpcError(e) ? e.details : (e as Error).message}`);
            else await new Promise((r) => setTimeout(r, 500 * attempt));
          }
        }
      }
    }
  }

  async onModuleDestroy() {
    await this.consumer?.disconnect().catch(() => undefined);
  }
}
