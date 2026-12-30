import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { fromStruct, toStruct, toTimestamp } from '@cms/service-kit';
import { LifecycleService } from '#application/lifecycle.service.js';
import { PluginRegistry } from '#application/registry.js';
import { RuntimeService } from '#application/runtime.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (actor?: { id?: string; displayName?: string }) =>
  actor?.id || actor?.displayName || undefined;

const pluginPackageMessage = (pluginPackage: any) => ({
  id: pluginPackage.id,
  version: pluginPackage.version,
  pluginApiVersion: pluginPackage.pluginApiVersion,
  coreCompat: pluginPackage.coreCompat,
  name: pluginPackage.name,
  summary: pluginPackage.summary,
  category: pluginPackage.category,
  publisher: pluginPackage.publisher,
  iconUrl: pluginPackage.iconUrl ?? '',
  manifest: toStruct(pluginPackage.manifest),
  source: pluginPackage.source,
});
const installationMessage = (installation: any, backendStatus = '') => ({
  id: installation.id,
  siteId: installation.siteId,
  pluginId: installation.pluginId,
  version: installation.version,
  status: installation.status,
  settings: toStruct(installation.settings),
  grantedPermissions: installation.grantedPermissions,
  lastError: installation.lastError ?? '',
  installedAt: toTimestamp(installation.installedAt),
  backendUrl: installation.backendUrl ?? '',
  backendStatus,
});

@Controller()
export class PluginStoreGrpcController {
  constructor(
    private readonly service: LifecycleService,
    private readonly runtime: RuntimeService,
    private readonly registry: PluginRegistry,
  ) {}

  @GrpcMethod('PluginStoreService', 'ListAvailablePlugins')
  async list(request: { category?: string; search?: string }) {
    return {
      plugins: (
        await this.service.listPackages(
          request.category || undefined,
          request.search || undefined,
        )
      ).map(pluginPackageMessage),
    };
  }
  @GrpcMethod('PluginStoreService', 'GetPluginPackage')
  async get(request: { pluginId: string; version?: string }) {
    return {
      plugin: pluginPackageMessage(
        await this.service.getPackage(request.pluginId, request.version || undefined),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'ListInstallations')
  async installations(request: { siteId: string }) {
    const rows = await this.service.listInstallations(request.siteId);
    return {
      installations: await Promise.all(
        rows.map(async (item) =>
          installationMessage(item, await this.runtime.backendStatus(item)),
        ),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'InstallPlugin')
  async install(request: any) {
    const item = await this.service.install({
      siteId: request.siteId,
      pluginId: request.pluginId,
      version: request.version,
      settings: fromStruct(request.settings),
      secrets: request.secrets ?? {},
      acceptedPermissions: request.acceptedPermissions ?? [],
      actor: actorOf(request.actor),
      backendUrl: request.backendUrl || undefined,
    });
    return { installation: installationMessage(item) };
  }
  @GrpcMethod('PluginStoreService', 'ConfigurePlugin')
  async configure(request: any) {
    return {
      installation: installationMessage(
        await this.service.configure(
          request.installationId,
          fromStruct(request.settings),
          request.secrets ?? {},
          actorOf(request.actor),
          request.backendUrl || undefined,
        ),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'SetPluginEnabled')
  async enable(request: { installationId: string; enabled: boolean }) {
    return {
      installation: installationMessage(
        await this.service.setEnabled(request.installationId, request.enabled),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'UninstallPlugin')
  async uninstall(request: { installationId: string; actor?: any }) {
    await this.service.uninstall(request.installationId, actorOf(request.actor));
    return {};
  }
  @GrpcMethod('PluginStoreService', 'GetInstallationLog')
  async log(request: { installationId: string }) {
    const steps = await this.service.steps(request.installationId);
    return {
      steps: steps.map((step) => ({
        operation: step.operation,
        contributionKey: step.contributionKey ?? '',
        status: step.status,
        detail: step.detail ?? '',
        startedAt: toTimestamp(step.startedAt),
      })),
    };
  }
  @GrpcMethod('PluginStoreService', 'SyncRegistry')
  sync() {
    return this.registry.syncRemote();
  }
  @GrpcMethod('PluginStoreService', 'InvokePluginAction')
  async action(request: {
    installationId: string;
    action: string;
    input?: any;
    actor?: any;
  }) {
    return {
      output: toStruct(
        await this.runtime.invokeAction(
          request.installationId,
          request.action,
          fromStruct(request.input),
          // o backend do plugin mostra o nome; o id da pessoa não sai do CMS
          request.actor?.displayName || undefined,
        ),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'InvokePublicAction')
  async publicAction(request: {
    siteId: string;
    pluginId: string;
    action: string;
    input?: any;
  }) {
    return {
      output: toStruct(
        await this.runtime.invokePublicAction(
          request.siteId,
          request.pluginId,
          request.action,
          fromStruct(request.input),
        ),
      ),
    };
  }
  @GrpcMethod('PluginStoreService', 'RenderBlock')
  async render(request: {
    siteId: string;
    blockType: string;
    props?: any;
    data?: any;
    locale?: string;
  }) {
    return {
      html: await this.runtime.renderBlock(
        request.siteId,
        request.blockType,
        fromStruct(request.props),
        fromStruct(request.data).value ?? null,
        request.locale ?? '',
      ),
    };
  }
}
