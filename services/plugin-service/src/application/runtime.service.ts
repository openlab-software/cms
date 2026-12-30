import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { Kafka, logLevel, type Consumer } from 'kafkajs';
import sanitizeHtml from 'sanitize-html';
import {
  envList,
  fromStruct,
  grpcClient,
  grpcClientAt,
  GrpcStatus,
  invalid,
  isGrpcError,
  newId,
  notFound,
  precondition,
  rpcError,
  toStruct,
  type GrpcClient,
} from '@cms/service-kit';
import { DB, schema, type PluginDb } from '#infrastructure/db.js';
import { PluginRegistry, type Manifest } from './registry.js';

const { installation, installationResource, pluginPackage } = schema;
type InstallationRow = typeof installation.$inferSelect;

const catalogItems = () =>
  grpcClient('cms.catalog.v1.ItemService', 'CATALOG_GRPC_URL', 'localhost:50052');
interface CoreEvent {
  id: string;
  type: string;
  occurredAt: string;
  aggregateId: string;
  payload: Record<string, unknown>;
}
const isUuid = (text: string) => /^[0-9a-f-]{36}$/i.test(text);
const FOR_THE_PERSON = new Set<number>([
  GrpcStatus.INVALID_ARGUMENT,
  GrpcStatus.NOT_FOUND,
  GrpcStatus.ALREADY_EXISTS,
  GrpcStatus.FAILED_PRECONDITION,
]);

/**
 * HTML permitido em blocos renderizados por backends de plugins: conteúdo, sem script,
 * estilo inline ou eventos.
 */
const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [
    'section',
    'article',
    'header',
    'footer',
    'div',
    'span',
    'p',
    'h2',
    'h3',
    'h4',
    'ul',
    'ol',
    'li',
    'a',
    'strong',
    'em',
    'b',
    'i',
    'small',
    'time',
    'img',
    'figure',
    'figcaption',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'br',
    'hr',
    'blockquote',
    'code',
  ],
  allowedAttributes: {
    '*': ['class', 'id', 'title', 'aria-label', 'data-track'],
    'a': ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    time: ['datetime'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: {
    'a': sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
  },
};

/**
 * Fala com os backends dos plugins (cms.plugin.v1.PluginRuntimeService): confere a
 * identidade na instalação, avisa o ciclo de vida, repassa ações do admin, pede HTML de
 * blocos e
 * entrega eventos do Kafka.
 * O core nunca executa código do plugin no próprio processo: tudo passa por gRPC, com
 * prazo curto.
 */
@Injectable()
export class RuntimeService implements OnModuleDestroy {
  private readonly log = new Logger(RuntimeService.name);
  private consumer?: Consumer;

  constructor(
    @Inject(DB) private readonly db: PluginDb,
    private readonly registry: PluginRegistry,
  ) {}

  client(url: string): GrpcClient {
    if (!/^[a-zA-Z0-9.-]+:\d{2,5}$/.test(url))
      throw invalid('Endereço do backend deve ser host:porta');
    return grpcClientAt('cms.plugin.v1.PluginRuntimeService', url);
  }

  private timeout(manifest: Manifest) {
    return Number(manifest.backend?.timeoutMs ?? 2000);
  }

  /** Confere se o endereço responde e se é mesmo este plugin, nesta versão. */
  async verify(url: string, manifest: Manifest) {
    let description;
    try {
      description = await this.client(url).Describe(
        {},
        { deadlineMs: Math.max(3000, this.timeout(manifest)) },
      );
    } catch (error) {
      throw precondition(
        `Backend do plugin não respondeu em ${url}: ` +
          (isGrpcError(error) ? error.details : (error as Error).message),
      );
    }
    const remote = fromStruct(description.manifest) as Manifest;
    if (remote.id !== manifest.id || remote.version !== manifest.version) {
      throw precondition(
        `O backend em ${url} é ${remote.id}@${remote.version}, esperado ${manifest.id}@` +
          manifest.version,
      );
    }
  }

  private installationMessage(installation: InstallationRow) {
    return {
      id: installation.id,
      siteId: installation.siteId,
      pluginId: installation.pluginId,
      version: installation.version,
      status: installation.status,
      settings: toStruct(installation.settings as Record<string, unknown>),
      grantedPermissions: installation.grantedPermissions,
      lastError: installation.lastError ?? '',
      backendUrl: installation.backendUrl ?? '',
      backendStatus: '',
    };
  }

  async lifecycle(
    installation: InstallationRow,
    manifest: Manifest,
    operation: string,
    fromVersion = '',
  ) {
    if (!manifest.backend || !installation.backendUrl) return;
    const reply = await this.client(installation.backendUrl).OnLifecycle(
      { operation, installation: this.installationMessage(installation), fromVersion },
      { deadlineMs: 10_000 },
    );
    if (!reply.ok)
      throw precondition(
        `O plugin recusou ${operation}: ${reply.message || 'sem motivo'}`,
      );
  }

  private async manifestOf(installation: InstallationRow): Promise<Manifest> {
    const [packageRow] = await this.db
      .select()
      .from(pluginPackage)
      .where(
        and(
          eq(pluginPackage.id, installation.pluginId),
          eq(pluginPackage.version, installation.version),
        ),
      );
    if (!packageRow) throw notFound('Pacote do plugin');
    return packageRow.manifest as Manifest;
  }

  private async active(installationId: string) {
    const [installationRow] = await this.db
      .select()
      .from(installation)
      .where(eq(installation.id, installationId));
    if (!installationRow) throw notFound('Instalação');
    if (installationRow.status !== 'ACTIVE')
      throw precondition(
        installationRow.status === 'DISABLED'
          ? 'Plugin desativado'
          : `Plugin em ${installationRow.status}`,
      );
    if (!installationRow.backendUrl) throw precondition('Este plugin não tem backend');
    return installationRow;
  }

  /**
   * Ação disparada pelo admin. Só as declaradas no manifesto (contributes.actions)
   * passam.
   */
  async invokeAction(
    installationId: string,
    action: string,
    input: Record<string, unknown>,
    actor?: string,
  ) {
    const installation = await this.active(installationId);
    const manifest = await this.manifestOf(installation);
    if (
      !(manifest.contributes?.actions ?? []).some(
        (declaredAction: Manifest) => declaredAction.key === action,
      )
    )
      throw invalid(`Ação ${action} não declarada pelo plugin`);
    return this.callAction(installation, manifest, action, {
      ...input,
      __actor: actor ?? 'admin',
    });
  }

  /**
   * Ação chamada por um visitante do site. Só as que o manifesto marca como públicas, com
   * a entrada conferida pelo esquema e sem os campos reservados ao core.
   */
  async invokePublicAction(
    siteId: string,
    pluginId: string,
    action: string,
    input: Record<string, unknown>,
  ) {
    const [installationRow] = await this.db
      .select()
      .from(installation)
      .where(and(eq(installation.siteId, siteId), eq(installation.pluginId, pluginId)));
    if (installationRow?.status !== 'ACTIVE') throw notFound('Plugin');
    const manifest = await this.manifestOf(installationRow);
    const declared = (manifest.contributes?.actions ?? []).find(
      (item: Manifest) => item.key === action && item.public,
    );
    const isGranted = installationRow.grantedPermissions.includes('site.actions:write');
    if (!declared || !isGranted) throw notFound('Ação');
    const data = Object.fromEntries(
      Object.entries(input).filter(([key]) => !key.startsWith('__')),
    );
    const validate = this.registry.ajv.compile(declared.inputSchema);
    if (!validate(data)) {
      const [error] = validate.errors ?? [];
      const key =
        error?.keyword === 'required'
          ? String(error.params.missingProperty)
          : (error?.instancePath.split('/')[1] ?? '');
      const label = declared.inputSchema.properties?.[key]?.title ?? key;
      throw invalid(label ? `Confira “${label}”` : 'Dados inválidos');
    }
    return this.callAction(installationRow, manifest, action, {
      ...data,
      ...(declared.lookup && {
        __items: await this.lookup(siteId, manifest, declared.lookup, data),
      }),
    });
  }

  /** Itens do catálogo citados na entrada: o que não está publicado fica de fora. */
  private async lookup(
    siteId: string,
    manifest: Manifest,
    { collection, field }: { collection: string; field: string },
    data: Record<string, unknown>,
  ) {
    const code = (manifest.contributes?.collections ?? []).find(
      (item: Manifest) => item.key === collection,
    )?.code;
    const cited = Array.isArray(data[field])
      ? (data[field] as Manifest[])
      : [data[field]];
    const ids = [
      ...new Set(
        cited.map((item) => String((item as Manifest)?.id ?? item ?? '')).filter(isUuid),
      ),
    ].slice(0, 50);
    const items = await Promise.all(
      ids.map((itemId) =>
        catalogItems()
          .GetItem({ siteId, collectionCode: code, itemId })
          .then(({ item }) => fromStruct(item.data))
          .catch((error) => {
            if (isGrpcError(error) && error.code === GrpcStatus.NOT_FOUND) return null;
            throw error;
          }),
      ),
    );
    return items.filter(Boolean);
  }

  private async callAction(
    installationRow: InstallationRow,
    manifest: Manifest,
    action: string,
    input: Record<string, unknown>,
  ) {
    if (!installationRow.backendUrl) throw precondition('Este plugin não tem backend');
    try {
      const reply = await this.client(installationRow.backendUrl).HandleAction(
        { installationId: installationRow.id, action, input: toStruct(input) },
        { deadlineMs: Math.max(5000, this.timeout(manifest)) },
      );
      return fromStruct(reply.output);
    } catch (error) {
      // o que é para a pessoa corrigir chega a ela como o plugin escreveu
      if (isGrpcError(error) && FOR_THE_PERSON.has(error.code))
        throw rpcError(error.code, error.details);
      throw rpcError(
        GrpcStatus.UNAVAILABLE,
        'Backend do plugin falhou: ' +
          (isGrpcError(error) ? error.details : (error as Error).message),
      );
    }
  }

  /**
   * HTML de um bloco renderizado pelo backend do plugin dono do tipo de bloco, já
   * sanitizado.
   */
  async renderBlock(
    siteId: string,
    blockType: string,
    props: Record<string, unknown>,
    data: unknown,
    locale: string,
  ) {
    const rows = await this.db
      .select({ installation })
      .from(installationResource)
      .innerJoin(installation, eq(installation.id, installationResource.installationId))
      .where(
        and(
          eq(installation.siteId, siteId),
          eq(installationResource.resourceKind, 'BLOCK_TYPE'),
          eq(installationResource.resourceId, blockType),
        ),
      );
    const installationRow = rows[0]?.installation;
    if (
      !installationRow ||
      installationRow.status !== 'ACTIVE' ||
      !installationRow.backendUrl
    )
      return '';
    const manifest = await this.manifestOf(installationRow);
    try {
      const reply = await this.client(installationRow.backendUrl).HandleAction(
        {
          installationId: installationRow.id,
          action: 'render-block',
          input: toStruct({ blockType, props, data: data ?? null, locale, siteId }),
        },
        { deadlineMs: this.timeout(manifest) },
      );
      return sanitizeHtml(String(fromStruct(reply.output).html ?? ''), SANITIZE);
    } catch (error) {
      this.log.warn(
        `render-block ${blockType}: ` +
          (isGrpcError(error) ? error.details : (error as Error).message),
      );
      return '';
    }
  }

  async backendStatus(installation: InstallationRow): Promise<'UP' | 'DOWN' | 'NONE'> {
    if (!installation.backendUrl) return 'NONE';
    try {
      await this.client(installation.backendUrl).Describe({}, { deadlineMs: 1500 });
      return 'UP';
    } catch {
      return 'DOWN';
    }
  }

  /* ---------------- eventos: Kafka → HandleEvent ---------------- */

  /**
   * Consome os tópicos de eventos do core e entrega a cada instalação ativa cujas
   * assinaturas (eventSubscriptions) casem com o tipo e cujo site seja o do evento.
   * Entrega pelo
   * menos uma vez, com até 3 tentativas
   * por plugin; o backend deve ser idempotente pelo id do evento.
   */
  async startEventConsumer() {
    const brokers = envList('KAFKA_BROKERS');
    if (!brokers.length) {
      this.log.warn('KAFKA_BROKERS vazio: eventos para plugins desligados');
      return;
    }
    const topics = envList(
      'PLUGIN_EVENT_TOPICS',
      'cms.content.events,cms.catalog.events,cms.media.events',
    );
    const kafka = new Kafka({
      clientId: 'plugin-service',
      brokers,
      logLevel: logLevel.NOTHING,
      retry: { retries: 5 },
    });
    const consumer = kafka.consumer({ groupId: 'plugin-service-events' });
    this.consumer = consumer;
    for (let attempt = 1; ; attempt++) {
      try {
        await consumer.connect();
        await consumer.subscribe({ topics, fromBeginning: false });
        break;
      } catch (error) {
        if (attempt % 10 === 1)
          this.log.warn(
            `Kafka indisponível para eventos de plugins (tentativa ${attempt}): ` +
              (error as Error).message,
          );
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(30_000, 2000 * attempt)),
        );
      }
    }
    await consumer.run({
      eachMessage: async ({ topic, message }) => {
        try {
          const event = JSON.parse(message.value?.toString() ?? '{}') as {
            id: string;
            type: string;
            occurredAt: string;
            aggregateId: string;
            payload: Record<string, unknown>;
          };
          await this.dispatch(topic, event);
        } catch (error) {
          this.log.error(`Evento ignorado (${topic}): ${(error as Error).message}`);
        }
      },
    });
    this.log.log(`Entregando eventos de ${topics.join(', ')} aos plugins`);
  }

  private async dispatch(topic: string, event: CoreEvent) {
    const siteId = String(event.payload?.siteId ?? '');
    if (!siteId || !event.type) return;
    const installs = await this.db
      .select()
      .from(installation)
      .where(
        and(eq(installation.siteId, siteId), inArray(installation.status, ['ACTIVE'])),
      );
    // em paralelo: um plugin fora do ar não atrasa este evento para os outros
    await Promise.all(
      installs.map((installationRow) => this.deliver(installationRow, topic, event)),
    );
  }

  private async deliver(installation: InstallationRow, topic: string, event: CoreEvent) {
    if (!installation.backendUrl) return;
    const manifest = await this.manifestOf(installation);
    if (!(installation.grantedPermissions ?? []).includes('events:subscribe')) return;
    for (const subscription of manifest.contributes?.eventSubscriptions ?? []) {
      if (
        !(subscription.eventTypes as string[]).some(
          (eventType) =>
            eventType === event.type ||
            (eventType.endsWith('.*') && event.type.startsWith(eventType.slice(0, -1))),
        )
      )
        continue;
      const cloudEvent = {
        specversion: '1.0',
        id: event.id ?? newId(),
        source: `cms/${topic}`,
        type: event.type,
        time: event.occurredAt ?? new Date().toISOString(),
        subject: event.aggregateId,
        data: { ...event.payload, action: subscription.action },
      };
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await this.client(installation.backendUrl).HandleEvent(
            { installationId: installation.id, cloudEvent: toStruct(cloudEvent) },
            { deadlineMs: this.timeout(manifest) },
          );
          break;
        } catch (error) {
          if (attempt === 3)
            this.log.warn(
              `Evento ${event.type} não entregue a ${installation.pluginId}: ` +
                (isGrpcError(error) ? error.details : (error as Error).message),
            );
          else await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        }
      }
    }
  }

  async onModuleDestroy() {
    await this.consumer?.disconnect().catch(() => undefined);
  }
}
