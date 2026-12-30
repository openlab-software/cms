import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  conflict,
  grpcClient,
  invalid,
  isGrpcError,
  newId,
  notFound,
  precondition,
  toStruct,
  toValue,
  withFieldOrder,
} from '@cms/service-kit';
import { DB, schema, type PluginDb } from '#infrastructure/db.js';
import { PluginRegistry, type Manifest } from './registry.js';
import { render, type TemplateContext } from './templating.js';
import { RuntimeService } from './runtime.service.js';

const { pluginPackage, installation, installationResource, lifecycleStep } = schema;
type InstallationRow = typeof installation.$inferSelect;
type Resource = { key: string; owner: string; kind: string; id: string; hash: string };

const clients = {
  connections: () =>
    grpcClient(
      'cms.integration.v1.ConnectionService',
      'INTEGRATION_GRPC_URL',
      'localhost:50056',
    ),
  mappings: () =>
    grpcClient(
      'cms.integration.v1.MappingService',
      'INTEGRATION_GRPC_URL',
      'localhost:50056',
    ),
  collections: () =>
    grpcClient('cms.catalog.v1.CollectionService', 'CATALOG_GRPC_URL', 'localhost:50052'),
  dataSources: () =>
    grpcClient('cms.catalog.v1.DataSourceService', 'CATALOG_GRPC_URL', 'localhost:50052'),
  blockTypes: () =>
    grpcClient('cms.content.v1.BlockTypeService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  pages: () =>
    grpcClient('cms.content.v1.PageService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  publishing: () =>
    grpcClient('cms.content.v1.PublishingService', 'CONTENT_GRPC_URL', 'localhost:50051'),
};
const hashOf = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const errorText = (error: unknown) =>
  isGrpcError(error) ? error.details : (error as Error).message;

/**
 * Ciclo de vida dos plugins como saga: cada contribuição do manifesto vira um passo
 * aplicado por gRPC no serviço dono (integration, catalog, content). Tudo que foi criado
 * fica em
 * installation_resource; se um passo falha, os anteriores são desfeitos em ordem inversa
 * (compensação).
 */
@Injectable()
export class LifecycleService {
  private readonly log = new Logger(LifecycleService.name);
  constructor(
    @Inject(DB) private readonly db: PluginDb,
    private readonly registry: PluginRegistry,
    private readonly runtime: RuntimeService,
  ) {}

  /* ---------------- loja ---------------- */

  async listPackages(category?: string, search?: string) {
    const rows = await this.db
      .select()
      .from(pluginPackage)
      .orderBy(asc(pluginPackage.name), desc(pluginPackage.registeredAt));
    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows) if (!latest.has(row.id)) latest.set(row.id, row);
    return [...latest.values()].filter(
      (plugin) =>
        (!category || plugin.category === category) &&
        (!search ||
          `${plugin.name} ${plugin.summary}`
            .toLowerCase()
            .includes(search.toLowerCase())),
    );
  }

  async getPackage(id: string, version?: string) {
    const rows = await this.db
      .select()
      .from(pluginPackage)
      .where(
        version
          ? and(eq(pluginPackage.id, id), eq(pluginPackage.version, version))
          : eq(pluginPackage.id, id),
      )
      .orderBy(desc(pluginPackage.registeredAt));
    if (!rows[0]) throw notFound('Plugin');
    return rows[0];
  }

  listInstallations(siteId: string) {
    return this.db.select().from(installation).where(eq(installation.siteId, siteId));
  }

  async getInstallation(id: string) {
    const [item] = await this.db
      .select()
      .from(installation)
      .where(eq(installation.id, id));
    if (!item) throw notFound('Instalação');
    return item;
  }

  steps(installationId: string) {
    return this.db
      .select()
      .from(lifecycleStep)
      .where(eq(lifecycleStep.installationId, installationId))
      .orderBy(asc(lifecycleStep.startedAt));
  }

  /* ---------------- instalar ---------------- */

  async install(input: {
    siteId: string;
    pluginId: string;
    version?: string;
    settings: Record<string, unknown>;
    secrets: Record<string, string>;
    acceptedPermissions: string[];
    actor?: string;
    backendUrl?: string;
  }): Promise<InstallationRow> {
    const pluginPackage = await this.getPackage(
      input.pluginId,
      input.version || undefined,
    );
    const manifest = pluginPackage.manifest as Manifest;
    const [existing] = await this.db
      .select()
      .from(installation)
      .where(
        and(
          eq(installation.siteId, input.siteId),
          eq(installation.pluginId, pluginPackage.id),
        ),
      );
    if (existing && existing.status !== 'FAILED')
      throw conflict('Plugin já instalado neste site');
    if (existing)
      await this.db.delete(installation).where(eq(installation.id, existing.id));

    const settings = this.validateSettings(manifest, input.settings);
    for (const secret of manifest.settings?.secrets ?? []) {
      if (secret.required && !input.secrets?.[secret.key])
        throw invalid(`Informe o segredo "${secret.title}"`);
    }
    const context: TemplateContext = { settings, secrets: input.secrets ?? {} };
    const required: string[] = manifest.permissions ?? [];
    const accepted = new Set(input.acceptedPermissions ?? []);
    const missing = required.filter(
      (permission) =>
        !accepted.has(permission) && !accepted.has(render(permission, context)),
    );
    if (missing.length)
      throw precondition(
        'Permissões não aceitas: ' +
          missing.map((permission) => render(permission, context)).join(', '),
      );
    let backendUrl: string | null = null;
    if (manifest.backend) {
      backendUrl = (input.backendUrl || manifest.backend.defaultUrl || '').trim();
      if (!backendUrl)
        throw invalid('Informe o endereço do backend do plugin (host:porta)');
      // falha cedo: nada é criado se o backend não responde
      await this.runtime.verify(backendUrl, manifest);
    }

    const installationRow: InstallationRow = {
      id: newId(),
      siteId: input.siteId,
      pluginId: pluginPackage.id,
      version: pluginPackage.version,
      status: 'INSTALLING',
      settings,
      secretRefs: Object.fromEntries(
        Object.keys(input.secrets ?? {}).map((key) => [key, 'stored-in-connection']),
      ),
      grantedPermissions: required.map((permission) => render(permission, context)),
      lastError: null,
      backendUrl,
      installedAt: new Date(),
      createdAt: new Date(),
      createdBy: input.actor ?? null,
      updatedAt: new Date(),
      updatedBy: input.actor ?? null,
    };
    await this.db.insert(installation).values(installationRow);

    const created: Resource[] = [];
    try {
      await this.applyContributions(
        installationRow,
        manifest,
        context,
        created,
        input.actor,
      );
      if (manifest.backend)
        await this.step(installationRow, 'INSTALL', 'backend:onLifecycle', () =>
          this.runtime.lifecycle(installationRow, manifest, 'INSTALL'),
        );
      await this.db
        .update(installation)
        .set({ status: 'ACTIVE', updatedAt: new Date() })
        .where(eq(installation.id, installationRow.id));
    } catch (error) {
      const message = errorText(error);
      this.log.error(`Falha instalando ${pluginPackage.id}: ${message}`);
      await this.compensate(installationRow, created);
      await this.db
        .update(installation)
        .set({ status: 'FAILED', lastError: message, updatedAt: new Date() })
        .where(eq(installation.id, installationRow.id));
    }
    return this.getInstallation(installationRow.id);
  }

  private validateSettings(manifest: Manifest, settings: Record<string, unknown>) {
    const validated = structuredClone(settings ?? {});
    const schema = manifest.settings?.schema;
    if (schema) {
      const validate = this.registry.ajv.compile(schema);
      if (!validate(validated))
        throw invalid(
          'Configuração inválida: ' +
            this.registry.ajv.errorsText(validate.errors, { dataVar: 'configuração' }),
        );
    }
    return validated;
  }

  private async step<T>(
    installationRow: InstallationRow,
    operation: 'INSTALL' | 'CONFIGURE' | 'UNINSTALL',
    key: string,
    run: () => Promise<T>,
  ): Promise<T> {
    const id = newId();
    await this.db.insert(lifecycleStep).values({
      id,
      installationId: installationRow.id,
      operation,
      contributionKey: key,
      status: 'PENDING',
    });
    try {
      const result = await run();
      await this.db
        .update(lifecycleStep)
        .set({ status: 'DONE', finishedAt: new Date() })
        .where(eq(lifecycleStep.id, id));
      return result;
    } catch (error) {
      await this.db
        .update(lifecycleStep)
        .set({ status: 'FAILED', detail: errorText(error), finishedAt: new Date() })
        .where(eq(lifecycleStep.id, id));
      throw error;
    }
  }

  private async remember(
    installationRow: InstallationRow,
    created: Resource[],
    resource: Resource,
  ) {
    created.push(resource);
    await this.db.insert(installationResource).values({
      installationId: installationRow.id,
      contributionKey: resource.key,
      ownerService: resource.owner,
      resourceKind: resource.kind,
      resourceId: resource.id,
      contributionHash: resource.hash,
    });
  }

  private async applyContributions(
    installationRow: InstallationRow,
    manifest: Manifest,
    context: TemplateContext,
    created: Resource[],
    actor?: string,
  ) {
    const actorMessage = {
      id: actor ?? `plugin:${manifest.id}`,
      displayName: actor ?? `plugin:${manifest.id}`,
    };
    const contributes = manifest.contributes ?? {};
    const ids = new Map<string, string>(); // "tipo:chave" -> id criado

    for (const connection of contributes.connections ?? []) {
      const config = render(connection.config, context);
      const secretRefs = Object.fromEntries(
        Object.entries(
          render(connection.secretRefs ?? {}, context) as Record<string, string>,
        ).filter(([, value]) => value),
      );
      const result = await this.step(
        installationRow,
        'INSTALL',
        `connection:${connection.key}`,
        () =>
          clients.connections().UpsertConnection({
            connection: {
              siteId: installationRow.siteId,
              connectorId: connection.connector,
              name: connection.name,
              config: toStruct(config),
              secretRefs,
              mode: connection.initialMode ?? 'ACTIVE',
            },
            installationId: installationRow.id,
            actor: actorMessage,
          }),
      );
      ids.set(`connection:${connection.key}`, result.connection.id);
      await this.remember(installationRow, created, {
        key: `connection:${connection.key}`,
        owner: 'integration-service',
        kind: 'CONNECTION',
        id: result.connection.id,
        hash: hashOf(connection),
      });
      for (const mapping of connection.mappings ?? []) {
        const file = await this.registry.readJson(
          manifest.id,
          manifest.version,
          mapping.file,
        );
        await this.step(
          installationRow,
          'INSTALL',
          `mapping:${connection.key}:${mapping.entity}`,
          () =>
            clients.mappings().SaveMapping({
              mapping: {
                connectionId: result.connection.id,
                entity: mapping.entity,
                direction: mapping.direction,
                expression: toStruct(file.expression ?? file),
              },
              actor: actorMessage,
            }),
        );
      }
    }

    for (const collection of contributes.collections ?? []) {
      const itemSchema = withFieldOrder(
        await this.registry.readJson(
          manifest.id,
          manifest.version,
          collection.itemSchema,
        ),
      );
      const result = await this.step(
        installationRow,
        'INSTALL',
        `collection:${collection.key}`,
        () =>
          clients.collections().CreateCollection({
            collection: {
              siteId: installationRow.siteId,
              code: collection.code,
              name: collection.name,
              itemSchema: toStruct(itemSchema),
              sourceKind: collection.sourceKind,
              connectionId: collection.connection
                ? ids.get(`connection:${collection.connection}`)
                : '',
              externalEntity: collection.externalEntity ?? '',
              cacheTtlSeconds: collection.cacheTtlSeconds ?? 300,
              detailRoutePattern: render(collection.detailRoutePattern ?? '', context),
              pluginId: manifest.id,
            },
            installationId: installationRow.id,
            actor: actorMessage,
          }),
      );
      ids.set(`collection:${collection.key}`, result.collection.id);
      await this.remember(installationRow, created, {
        key: `collection:${collection.key}`,
        owner: 'catalog-service',
        kind: 'COLLECTION',
        id: result.collection.id,
        hash: hashOf(collection),
      });
    }

    for (const dataSource of contributes.dataSources ?? []) {
      const query = render(dataSource.query ?? {}, context) as {
        filters?: { field: string; operator: string; value: unknown }[];
        sort?: unknown[];
        limit?: number;
      };
      const result = await this.step(
        installationRow,
        'INSTALL',
        `dataSource:${dataSource.key}`,
        () =>
          clients.dataSources().UpsertDataSource({
            dataSource: {
              siteId: installationRow.siteId,
              name: dataSource.name,
              collectionId: ids.get(`collection:${dataSource.collection}`),
              kind: dataSource.kind,
              resultShape: dataSource.resultShape ?? 'LIST',
              query: {
                filters: (query.filters ?? []).map((filter) => ({
                  ...filter,
                  value: toValue(filter.value),
                })),
                sort: query.sort ?? [],
                search: '',
                fields: [],
              },
              limit: query.limit ?? 0,
              params: dataSource.params ?? [],
              onError: dataSource.onError ?? 'STALE',
            },
            installationId: installationRow.id,
            actor: actorMessage,
          }),
      );
      ids.set(`dataSource:${dataSource.key}`, result.dataSource.id);
      await this.remember(installationRow, created, {
        key: `dataSource:${dataSource.key}`,
        owner: 'catalog-service',
        kind: 'DATA_SOURCE',
        id: result.dataSource.id,
        hash: hashOf(dataSource),
      });
    }

    for (const blockType of contributes.blockTypes ?? []) {
      // {{settings.x}} no `default` de uma propriedade preenche os blocos novos
      const propsSchema = render(
        withFieldOrder(
          await this.registry.readJson(
            manifest.id,
            manifest.version,
            blockType.propsSchema,
          ),
        ),
        context,
      );
      const backendRendered = blockType.renderer === 'backend';
      const defaults = Object.fromEntries(
        Object.entries(
          (propsSchema.properties ?? {}) as Record<string, { default?: unknown }>,
        )
          .filter(([, setting]) => setting.default !== undefined)
          .map(([key, setting]) => [key, setting.default]),
      );
      await this.step(installationRow, 'INSTALL', `blockType:${blockType.key}`, () =>
        clients.blockTypes().RegisterBlockType({
          blockType: {
            code: blockType.code,
            name: blockType.name,
            category: blockType.category,
            isContainer: !!blockType.isContainer,
            propsSchema: toStruct(propsSchema),
            defaultProps: toStruct({
              ...defaults,
              ...(blockType.defaultDataSource
                ? {
                    __defaultDataSourceId: ids.get(
                      `dataSource:${blockType.defaultDataSource}`,
                    ),
                  }
                : {}),
            }),
            supportsDataSource: !!blockType.supportsDataSource,
            rendererKey: backendRendered
              ? `backend:${blockType.rendererKey}`
              : blockType.rendererKey,
            hydrate: backendRendered ? 'none' : (blockType.hydrate ?? 'none'),
            schemaVersion: 1,
            icon: blockType.icon ?? '',
          },
          installationId: installationRow.id,
        }),
      );
      await this.remember(installationRow, created, {
        key: `blockType:${blockType.key}`,
        owner: 'content-service',
        kind: 'BLOCK_TYPE',
        id: blockType.code,
        hash: hashOf(blockType),
      });
    }

    for (const template of contributes.pageTemplates ?? []) {
      if (!template.createPage) continue;
      const file = await this.registry.readJson(
        manifest.id,
        manifest.version,
        template.tree,
      );
      const tree = this.templateTree(render(file.root ?? [], context), ids);
      const path = render(template.createPage.path, context) as string;
      const pageId = await this.step(
        installationRow,
        'INSTALL',
        `page:${template.key}`,
        async () => {
          const created0 = await clients.pages().CreatePage({
            siteId: installationRow.siteId,
            pageType: template.pageType ?? 'LANDING',
            title: template.createPage.title,
            locale: '',
            slug: path,
            actor: actorMessage,
          });
          const ref = { kind: 'CONTENT_KIND_PAGE', versionId: created0.draftVersionId };
          const draftVersion = await clients.publishing().GetVersion({ ref });
          await clients.publishing().PatchDraft({
            ref,
            expectedRowVersion: draftVersion.version.summary.rowVersion,
            actor: actorMessage,
            operations: [{ op: 'replace', path: '/tree', value: toValue(tree) }],
          });
          await clients.publishing().Publish({
            ref,
            changeNote: `Criada pelo plugin ${manifest.name}`,
            actor: actorMessage,
          });
          return created0.page.id as string;
        },
      );
      await this.remember(installationRow, created, {
        key: `page:${template.key}`,
        owner: 'content-service',
        kind: 'PAGE',
        id: pageId,
        hash: hashOf(template),
      });
    }
  }

  /**
   * Converte a árvore do template (refs e chaves de fonte de dados) para o documento do
   * content-service.
   */
  private templateTree(nodes: Manifest[], ids: Map<string, string>): unknown[] {
    return nodes.map((node) => ({
      id: '',
      type: node.type,
      name: node.ref ?? null,
      props: node.props ?? {},
      locked: !!node.locked,
      dataSourceId: node.dataSource
        ? (ids.get(`dataSource:${node.dataSource}`) ?? null)
        : null,
      ...(node.children ? { children: this.templateTree(node.children, ids) } : {}),
    }));
  }

  /* ---------------- desfazer / desinstalar ---------------- */

  private async undo(resource: { kind: string; id: string }) {
    switch (resource.kind) {
      case 'PAGE':
        await clients
          .publishing()
          .Unpublish({ kind: 'CONTENT_KIND_PAGE', itemId: resource.id })
          .catch(() => undefined);
        await clients.pages().DeletePage({ pageId: resource.id });
        break;
      case 'BLOCK_TYPE':
        await clients.blockTypes().UnregisterBlockType({ code: resource.id });
        break;
      case 'DATA_SOURCE':
        await clients.dataSources().DeleteDataSource({ dataSourceId: resource.id });
        break;
      case 'COLLECTION':
        await clients
          .collections()
          .DeleteCollection({ collectionId: resource.id, keepItems: false });
        break;
      case 'CONNECTION':
        await clients.connections().DeleteConnection({ connectionId: resource.id });
        break;
    }
  }

  private async compensate(installationRow: InstallationRow, created: Resource[]) {
    for (const resource of [...created].reverse()) {
      try {
        await this.undo(resource);
        await this.db.insert(lifecycleStep).values({
          id: newId(),
          installationId: installationRow.id,
          operation: 'INSTALL',
          contributionKey: resource.key,
          status: 'COMPENSATED',
        });
      } catch (error) {
        this.log.error(`Compensação falhou em ${resource.key}: ${errorText(error)}`);
      }
    }
    await this.db
      .delete(installationResource)
      .where(eq(installationResource.installationId, installationRow.id));
  }

  async setEnabled(installationId: string, enabled: boolean) {
    const installationRow = await this.getInstallation(installationId);
    const pluginPackage = await this.getPackage(
      installationRow.pluginId,
      installationRow.version,
    );
    await this.runtime
      .lifecycle(
        installationRow,
        pluginPackage.manifest as Manifest,
        enabled ? 'ENABLE' : 'DISABLE',
      )
      .catch((error) => this.log.warn(`Backend: ${errorText(error)}`));
    await this.db
      .update(installation)
      .set({ status: enabled ? 'ACTIVE' : 'DISABLED', updatedAt: new Date() })
      .where(eq(installation.id, installationId));
    return this.getInstallation(installationId);
  }

  async uninstall(installationId: string, actor?: string) {
    const installationRow = await this.getInstallation(installationId);
    await this.db
      .update(installation)
      .set({ status: 'UNINSTALLING', updatedBy: actor })
      .where(eq(installation.id, installationRow.id));
    const pluginPackage = await this.getPackage(
      installationRow.pluginId,
      installationRow.version,
    ).catch(() => null);
    if (pluginPackage)
      await this.runtime
        .lifecycle(installationRow, pluginPackage.manifest as Manifest, 'UNINSTALL')
        .catch((error) => this.log.warn(`Backend na desinstalação: ${errorText(error)}`));
    const resources = await this.db
      .select()
      .from(installationResource)
      .where(eq(installationResource.installationId, installationRow.id))
      .orderBy(desc(installationResource.createdAt));
    for (const resource of resources) {
      await this.step(installationRow, 'UNINSTALL', resource.contributionKey, () =>
        this.undo({ kind: resource.resourceKind, id: resource.resourceId }),
      ).catch((error) =>
        this.log.warn(`Desinstalação: ${resource.contributionKey}: ${errorText(error)}`),
      );
    }
    await this.db.delete(installation).where(eq(installation.id, installationRow.id));
  }

  /* ---------------- configurar ---------------- */

  /**
   * Atualiza configurações e segredos e reaplica as conexões (o restante não depende de
   * configuração).
   */
  async configure(
    installationId: string,
    settingsPatch: Record<string, unknown>,
    secrets: Record<string, string>,
    actor?: string,
    backendUrl?: string,
  ) {
    const installationRow = await this.getInstallation(installationId);
    const pluginPackage = await this.getPackage(
      installationRow.pluginId,
      installationRow.version,
    );
    const manifest = pluginPackage.manifest as Manifest;
    const settings = this.validateSettings(manifest, {
      ...(installationRow.settings as object),
      ...settingsPatch,
    });
    const context: TemplateContext = { settings, secrets: secrets ?? {} };
    const resources = await this.db
      .select()
      .from(installationResource)
      .where(eq(installationResource.installationId, installationRow.id));
    for (const connection of manifest.contributes?.connections ?? []) {
      const connectionResource = resources.find(
        (resource) => resource.contributionKey === `connection:${connection.key}`,
      );
      if (!connectionResource) continue;
      const secretRefs = Object.fromEntries(
        Object.entries(
          render(connection.secretRefs ?? {}, context) as Record<string, string>,
        ).filter(([, value]) => value),
      );
      await this.step(installationRow, 'CONFIGURE', `connection:${connection.key}`, () =>
        clients.connections().UpsertConnection({
          connection: {
            id: connectionResource.resourceId,
            siteId: installationRow.siteId,
            connectorId: connection.connector,
            name: connection.name,
            config: toStruct(render(connection.config, context)),
            secretRefs,
          },
          actor: { id: actor ?? 'admin', displayName: actor ?? 'admin' },
        }),
      );
    }
    let url = installationRow.backendUrl;
    if (manifest.backend && backendUrl && backendUrl !== installationRow.backendUrl) {
      await this.runtime.verify(backendUrl, manifest);
      url = backendUrl;
    }
    await this.db
      .update(installation)
      .set({ settings, backendUrl: url, updatedAt: new Date(), updatedBy: actor })
      .where(eq(installation.id, installationRow.id));
    const updated = await this.getInstallation(installationRow.id);
    if (manifest.backend)
      await this.step(updated, 'CONFIGURE', 'backend:onLifecycle', () =>
        this.runtime.lifecycle(updated, manifest, 'CONFIGURE'),
      );
    return updated;
  }
}
