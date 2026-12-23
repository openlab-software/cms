import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  conflict, grpcClient, invalid, isGrpcError, newId, notFound, precondition, toStruct, toValue,
} from '@cms/service-kit';
import { DB, schema, type PluginDb } from '../infrastructure/db.js';
import { PluginRegistry, type Manifest } from './registry.js';
import { render, type TemplateContext } from './templating.js';
import { RuntimeService } from './runtime.service.js';

const { pluginPackage, installation, installationResource, lifecycleStep } = schema;
type InstallationRow = typeof installation.$inferSelect;
type Resource = { key: string; owner: string; kind: string; id: string; hash: string };

const c = {
  connections: () => grpcClient('cms.integration.v1.ConnectionService', 'INTEGRATION_GRPC_URL', 'localhost:50056'),
  mappings: () => grpcClient('cms.integration.v1.MappingService', 'INTEGRATION_GRPC_URL', 'localhost:50056'),
  collections: () => grpcClient('cms.catalog.v1.CollectionService', 'CATALOG_GRPC_URL', 'localhost:50052'),
  dataSources: () => grpcClient('cms.catalog.v1.DataSourceService', 'CATALOG_GRPC_URL', 'localhost:50052'),
  blockTypes: () => grpcClient('cms.content.v1.BlockTypeService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  pages: () => grpcClient('cms.content.v1.PageService', 'CONTENT_GRPC_URL', 'localhost:50051'),
  publishing: () => grpcClient('cms.content.v1.PublishingService', 'CONTENT_GRPC_URL', 'localhost:50051'),
};
const hashOf = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const errText = (e: unknown) => (isGrpcError(e) ? e.details : (e as Error).message);

/**
 * Ciclo de vida dos plugins como saga: cada contribuição do manifesto vira um passo aplicado por gRPC
 * no serviço dono (integration, catalog, content). Tudo que foi criado fica em installation_resource;
 * se um passo falha, os anteriores são desfeitos em ordem inversa (compensação).
 */
@Injectable()
export class LifecycleService {
  private readonly log = new Logger(LifecycleService.name);
  constructor(@Inject(DB) private readonly db: PluginDb, private readonly registry: PluginRegistry, private readonly runtime: RuntimeService) {}

  /* ---------------- loja ---------------- */

  async listPackages(category?: string, search?: string) {
    const rows = await this.db.select().from(pluginPackage).orderBy(asc(pluginPackage.name), desc(pluginPackage.registeredAt));
    const latest = new Map<string, typeof rows[number]>();
    for (const r of rows) if (!latest.has(r.id)) latest.set(r.id, r);
    return [...latest.values()].filter((p) => (!category || p.category === category)
      && (!search || `${p.name} ${p.summary}`.toLowerCase().includes(search.toLowerCase())));
  }

  async getPackage(id: string, version?: string) {
    const rows = await this.db.select().from(pluginPackage)
      .where(version ? and(eq(pluginPackage.id, id), eq(pluginPackage.version, version)) : eq(pluginPackage.id, id))
      .orderBy(desc(pluginPackage.registeredAt));
    if (!rows[0]) throw notFound('Plugin');
    return rows[0];
  }

  listInstallations(siteId: string) {
    return this.db.select().from(installation).where(eq(installation.siteId, siteId));
  }

  async getInstallation(id: string) {
    const [i] = await this.db.select().from(installation).where(eq(installation.id, id));
    if (!i) throw notFound('Instalação');
    return i;
  }

  steps(installationId: string) {
    return this.db.select().from(lifecycleStep).where(eq(lifecycleStep.installationId, installationId)).orderBy(asc(lifecycleStep.startedAt));
  }

  /* ---------------- instalar ---------------- */

  async install(input: {
    siteId: string; pluginId: string; version?: string; settings: Record<string, unknown>; secrets: Record<string, string>;
    acceptedPermissions: string[]; actor?: string; backendUrl?: string;
  }): Promise<InstallationRow> {
    const pkg = await this.getPackage(input.pluginId, input.version || undefined);
    const m = pkg.manifest as Manifest;
    const [existing] = await this.db.select().from(installation)
      .where(and(eq(installation.siteId, input.siteId), eq(installation.pluginId, pkg.id)));
    if (existing && existing.status !== 'FAILED') throw conflict('Plugin já instalado neste site');
    if (existing) await this.db.delete(installation).where(eq(installation.id, existing.id));

    const settings = this.validateSettings(m, input.settings);
    for (const s of m.settings?.secrets ?? []) {
      if (s.required && !input.secrets?.[s.key]) throw invalid(`Informe o segredo "${s.title}"`);
    }
    const ctx: TemplateContext = { settings, secrets: input.secrets ?? {} };
    const required: string[] = m.permissions ?? [];
    const accepted = new Set(input.acceptedPermissions ?? []);
    const missing = required.filter((p) => !accepted.has(p) && !accepted.has(render(p, ctx)));
    if (missing.length) throw precondition(`Permissões não aceitas: ${missing.map((p) => render(p, ctx)).join(', ')}`);
    let backendUrl: string | null = null;
    if (m.backend) {
      backendUrl = (input.backendUrl || m.backend.defaultUrl || '').trim();
      if (!backendUrl) throw invalid('Informe o endereço do backend do plugin (host:porta)');
      await this.runtime.verify(backendUrl, m); // falha cedo: nada é criado se o backend não responde
    }

    const inst: InstallationRow = {
      id: newId(), siteId: input.siteId, pluginId: pkg.id, version: pkg.version, status: 'INSTALLING', settings,
      secretRefs: Object.fromEntries(Object.keys(input.secrets ?? {}).map((k) => [k, 'stored-in-connection'])),
      grantedPermissions: required.map((p) => render(p, ctx)), lastError: null, backendUrl, installedAt: new Date(),
      createdAt: new Date(), createdBy: input.actor ?? null, updatedAt: new Date(), updatedBy: input.actor ?? null,
    };
    await this.db.insert(installation).values(inst);

    const created: Resource[] = [];
    try {
      await this.applyContributions(inst, m, ctx, created, input.actor);
      if (m.backend) await this.step(inst, 'INSTALL', 'backend:onLifecycle', () => this.runtime.lifecycle(inst, m, 'INSTALL'));
      await this.db.update(installation).set({ status: 'ACTIVE', updatedAt: new Date() }).where(eq(installation.id, inst.id));
    } catch (e) {
      const msg = errText(e);
      this.log.error(`Falha instalando ${pkg.id}: ${msg}`);
      await this.compensate(inst, created);
      await this.db.update(installation).set({ status: 'FAILED', lastError: msg, updatedAt: new Date() }).where(eq(installation.id, inst.id));
    }
    return this.getInstallation(inst.id);
  }

  private validateSettings(m: Manifest, settings: Record<string, unknown>) {
    const s = structuredClone(settings ?? {});
    const sch = m.settings?.schema;
    if (sch) {
      const validate = this.registry.ajv.compile(sch);
      if (!validate(s)) throw invalid(`Configuração inválida: ${this.registry.ajv.errorsText(validate.errors, { dataVar: 'configuração' })}`);
    }
    return s;
  }

  private async step<T>(inst: InstallationRow, op: 'INSTALL' | 'CONFIGURE' | 'UNINSTALL', key: string, fn: () => Promise<T>): Promise<T> {
    const id = newId();
    await this.db.insert(lifecycleStep).values({ id, installationId: inst.id, operation: op, contributionKey: key, status: 'PENDING' });
    try {
      const r = await fn();
      await this.db.update(lifecycleStep).set({ status: 'DONE', finishedAt: new Date() }).where(eq(lifecycleStep.id, id));
      return r;
    } catch (e) {
      await this.db.update(lifecycleStep).set({ status: 'FAILED', detail: errText(e), finishedAt: new Date() }).where(eq(lifecycleStep.id, id));
      throw e;
    }
  }

  private async remember(inst: InstallationRow, created: Resource[], r: Resource) {
    created.push(r);
    await this.db.insert(installationResource).values({
      installationId: inst.id, contributionKey: r.key, ownerService: r.owner, resourceKind: r.kind, resourceId: r.id, contributionHash: r.hash,
    });
  }

  private async applyContributions(inst: InstallationRow, m: Manifest, ctx: TemplateContext, created: Resource[], actor?: string) {
    const actorMsg = { id: actor ?? `plugin:${m.id}`, displayName: actor ?? `plugin:${m.id}` };
    const k = m.contributes ?? {};
    const ids = new Map<string, string>(); // "tipo:chave" -> id criado

    for (const conn of k.connections ?? []) {
      const config = render(conn.config, ctx);
      const secretRefs = Object.fromEntries(Object.entries(render(conn.secretRefs ?? {}, ctx) as Record<string, string>).filter(([, v]) => v));
      const res = await this.step(inst, 'INSTALL', `connection:${conn.key}`, () => c.connections().UpsertConnection({
        connection: { siteId: inst.siteId, connectorId: conn.connector, name: conn.name, config: toStruct(config), secretRefs, mode: conn.initialMode ?? 'ACTIVE' },
        installationId: inst.id, actor: actorMsg,
      }));
      ids.set(`connection:${conn.key}`, res.connection.id);
      await this.remember(inst, created, { key: `connection:${conn.key}`, owner: 'integration-service', kind: 'CONNECTION', id: res.connection.id, hash: hashOf(conn) });
      for (const mp of conn.mappings ?? []) {
        const file = await this.registry.readJson(m.id, m.version, mp.file);
        await this.step(inst, 'INSTALL', `mapping:${conn.key}:${mp.entity}`, () => c.mappings().SaveMapping({
          mapping: { connectionId: res.connection.id, entity: mp.entity, direction: mp.direction, expression: toStruct(file.expression ?? file) },
          actor: actorMsg,
        }));
      }
    }

    for (const col of k.collections ?? []) {
      const itemSchema = await this.registry.readJson(m.id, m.version, col.itemSchema);
      const res = await this.step(inst, 'INSTALL', `collection:${col.key}`, () => c.collections().CreateCollection({
        collection: {
          siteId: inst.siteId, code: col.code, name: col.name, itemSchema: toStruct(itemSchema), sourceKind: col.sourceKind,
          connectionId: col.connection ? ids.get(`connection:${col.connection}`) : '', externalEntity: col.externalEntity ?? '',
          cacheTtlSeconds: col.cacheTtlSeconds ?? 300, detailRoutePattern: render(col.detailRoutePattern ?? '', ctx), pluginId: m.id,
        },
        installationId: inst.id, actor: actorMsg,
      }));
      ids.set(`collection:${col.key}`, res.collection.id);
      await this.remember(inst, created, { key: `collection:${col.key}`, owner: 'catalog-service', kind: 'COLLECTION', id: res.collection.id, hash: hashOf(col) });
    }

    for (const ds of k.dataSources ?? []) {
      const q = render(ds.query ?? {}, ctx) as { filters?: { field: string; operator: string; value: unknown }[]; sort?: unknown[]; limit?: number };
      const res = await this.step(inst, 'INSTALL', `dataSource:${ds.key}`, () => c.dataSources().UpsertDataSource({
        dataSource: {
          siteId: inst.siteId, name: ds.name, collectionId: ids.get(`collection:${ds.collection}`), kind: ds.kind, resultShape: ds.resultShape ?? 'LIST',
          query: { filters: (q.filters ?? []).map((f) => ({ ...f, value: toValue(f.value) })), sort: q.sort ?? [], search: '', fields: [] },
          limit: q.limit ?? 0, params: ds.params ?? [], onError: ds.onError ?? 'STALE',
        },
        installationId: inst.id, actor: actorMsg,
      }));
      ids.set(`dataSource:${ds.key}`, res.dataSource.id);
      await this.remember(inst, created, { key: `dataSource:${ds.key}`, owner: 'catalog-service', kind: 'DATA_SOURCE', id: res.dataSource.id, hash: hashOf(ds) });
    }

    for (const bt of k.blockTypes ?? []) {
      const propsSchema = await this.registry.readJson(m.id, m.version, bt.propsSchema);
      const backendRendered = bt.renderer === 'backend';
      const defaults = Object.fromEntries(Object.entries((propsSchema.properties ?? {}) as Record<string, { default?: unknown }>)
        .filter(([, s]) => s.default !== undefined).map(([key, s]) => [key, s.default]));
      await this.step(inst, 'INSTALL', `blockType:${bt.key}`, () => c.blockTypes().RegisterBlockType({
        blockType: {
          code: bt.code, name: bt.name, category: bt.category, isContainer: !!bt.isContainer, propsSchema: toStruct(propsSchema),
          defaultProps: toStruct({ ...defaults, ...(bt.defaultDataSource ? { __defaultDataSourceId: ids.get(`dataSource:${bt.defaultDataSource}`) } : {}) }),
          supportsDataSource: !!bt.supportsDataSource, rendererKey: backendRendered ? `backend:${bt.rendererKey}` : bt.rendererKey,
          hydrate: backendRendered ? 'none' : bt.hydrate ?? 'none', schemaVersion: 1, icon: bt.icon ?? '',
        },
        installationId: inst.id,
      }));
      await this.remember(inst, created, { key: `blockType:${bt.key}`, owner: 'content-service', kind: 'BLOCK_TYPE', id: bt.code, hash: hashOf(bt) });
    }

    for (const tpl of k.pageTemplates ?? []) {
      if (!tpl.createPage) continue;
      const file = await this.registry.readJson(m.id, m.version, tpl.tree);
      const tree = this.templateTree(file.root ?? [], ids);
      const path = render(tpl.createPage.path, ctx) as string;
      const pageId = await this.step(inst, 'INSTALL', `page:${tpl.key}`, async () => {
        const created0 = await c.pages().CreatePage({
          siteId: inst.siteId, pageType: tpl.pageType ?? 'LANDING', title: tpl.createPage.title, locale: '', slug: path, actor: actorMsg,
        });
        const ref = { kind: 'CONTENT_KIND_PAGE', versionId: created0.draftVersionId };
        const v = await c.publishing().GetVersion({ ref });
        await c.publishing().PatchDraft({
          ref, expectedRowVersion: v.version.summary.rowVersion, actor: actorMsg,
          operations: [{ op: 'replace', path: '/tree', value: toValue(tree) }],
        });
        await c.publishing().Publish({ ref, changeNote: `Criada pelo plugin ${m.name}`, actor: actorMsg });
        return created0.page.id as string;
      });
      await this.remember(inst, created, { key: `page:${tpl.key}`, owner: 'content-service', kind: 'PAGE', id: pageId, hash: hashOf(tpl) });
    }
  }

  /** Converte a árvore do template (refs e chaves de fonte de dados) para o documento do content-service. */
  private templateTree(nodes: Manifest[], ids: Map<string, string>): unknown[] {
    return nodes.map((n) => ({
      id: '', type: n.type, name: n.ref ?? null, props: n.props ?? {}, locked: !!n.locked,
      dataSourceId: n.dataSource ? ids.get(`dataSource:${n.dataSource}`) ?? null : null,
      ...(n.children ? { children: this.templateTree(n.children, ids) } : {}),
    }));
  }

  /* ---------------- desfazer / desinstalar ---------------- */

  private async undo(r: { kind: string; id: string }) {
    switch (r.kind) {
      case 'PAGE':
        await c.publishing().Unpublish({ kind: 'CONTENT_KIND_PAGE', itemId: r.id }).catch(() => undefined);
        await c.pages().DeletePage({ pageId: r.id });
        break;
      case 'BLOCK_TYPE': await c.blockTypes().UnregisterBlockType({ code: r.id }); break;
      case 'DATA_SOURCE': await c.dataSources().DeleteDataSource({ dataSourceId: r.id }); break;
      case 'COLLECTION': await c.collections().DeleteCollection({ collectionId: r.id, keepItems: false }); break;
      case 'CONNECTION': await c.connections().DeleteConnection({ connectionId: r.id }); break;
    }
  }

  private async compensate(inst: InstallationRow, created: Resource[]) {
    for (const r of [...created].reverse()) {
      try {
        await this.undo(r);
        await this.db.insert(lifecycleStep).values({ id: newId(), installationId: inst.id, operation: 'INSTALL', contributionKey: r.key, status: 'COMPENSATED' });
      } catch (e) {
        this.log.error(`Compensação falhou em ${r.key}: ${errText(e)}`);
      }
    }
    await this.db.delete(installationResource).where(eq(installationResource.installationId, inst.id));
  }

  async setEnabled(installationId: string, enabled: boolean) {
    const inst = await this.getInstallation(installationId);
    const pkg = await this.getPackage(inst.pluginId, inst.version);
    await this.runtime.lifecycle(inst, pkg.manifest as Manifest, enabled ? 'ENABLE' : 'DISABLE').catch((e) => this.log.warn(`Backend: ${errText(e)}`));
    await this.db.update(installation).set({ status: enabled ? 'ACTIVE' : 'DISABLED', updatedAt: new Date() }).where(eq(installation.id, installationId));
    return this.getInstallation(installationId);
  }

  async uninstall(installationId: string, actor?: string) {
    const inst = await this.getInstallation(installationId);
    await this.db.update(installation).set({ status: 'UNINSTALLING', updatedBy: actor }).where(eq(installation.id, inst.id));
    const pkg = await this.getPackage(inst.pluginId, inst.version).catch(() => null);
    if (pkg) await this.runtime.lifecycle(inst, pkg.manifest as Manifest, 'UNINSTALL').catch((e) => this.log.warn(`Backend na desinstalação: ${errText(e)}`));
    const resources = await this.db.select().from(installationResource).where(eq(installationResource.installationId, inst.id))
      .orderBy(desc(installationResource.createdAt));
    for (const r of resources) {
      await this.step(inst, 'UNINSTALL', r.contributionKey, () => this.undo({ kind: r.resourceKind, id: r.resourceId }))
        .catch((e) => this.log.warn(`Desinstalação: ${r.contributionKey}: ${errText(e)}`));
    }
    await this.db.delete(installation).where(eq(installation.id, inst.id));
  }

  /* ---------------- configurar ---------------- */

  /** Atualiza configurações e segredos e reaplica as conexões (o restante não depende de configuração no MVP). */
  async configure(installationId: string, settingsPatch: Record<string, unknown>, secrets: Record<string, string>, actor?: string, backendUrl?: string) {
    const inst = await this.getInstallation(installationId);
    const pkg = await this.getPackage(inst.pluginId, inst.version);
    const m = pkg.manifest as Manifest;
    const settings = this.validateSettings(m, { ...(inst.settings as object), ...settingsPatch });
    const ctx: TemplateContext = { settings, secrets: secrets ?? {} };
    const resources = await this.db.select().from(installationResource).where(eq(installationResource.installationId, inst.id));
    for (const conn of m.contributes?.connections ?? []) {
      const res = resources.find((r) => r.contributionKey === `connection:${conn.key}`);
      if (!res) continue;
      const secretRefs = Object.fromEntries(Object.entries(render(conn.secretRefs ?? {}, ctx) as Record<string, string>).filter(([, v]) => v));
      await this.step(inst, 'CONFIGURE', `connection:${conn.key}`, () => c.connections().UpsertConnection({
        connection: { id: res.resourceId, siteId: inst.siteId, connectorId: conn.connector, name: conn.name, config: toStruct(render(conn.config, ctx)), secretRefs },
        actor: { id: actor ?? 'admin', displayName: actor ?? 'admin' },
      }));
    }
    let url = inst.backendUrl;
    if (m.backend && backendUrl && backendUrl !== inst.backendUrl) {
      await this.runtime.verify(backendUrl, m);
      url = backendUrl;
    }
    await this.db.update(installation).set({ settings, backendUrl: url, updatedAt: new Date(), updatedBy: actor }).where(eq(installation.id, inst.id));
    const updated = await this.getInstallation(inst.id);
    if (m.backend) await this.step(updated, 'CONFIGURE', 'backend:onLifecycle', () => this.runtime.lifecycle(updated, m, 'CONFIGURE'));
    return updated;
  }

}
