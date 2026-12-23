import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { fromStruct, toStruct, toTimestamp } from '@cms/service-kit';
import { LifecycleService } from '../application/lifecycle.service.js';
import { PluginRegistry } from '../application/registry.js';
import { RuntimeService } from '../application/runtime.service.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (a?: { id?: string; displayName?: string }) => a?.displayName || a?.id || undefined;

const pkgMsg = (p: any) => ({
  id: p.id, version: p.version, pluginApiVersion: p.pluginApiVersion, coreCompat: p.coreCompat, name: p.name, summary: p.summary,
  category: p.category, publisher: p.publisher, iconUrl: p.iconUrl ?? '', manifest: toStruct(p.manifest), source: p.source,
});
const instMsg = (i: any, backendStatus = '') => ({
  id: i.id, siteId: i.siteId, pluginId: i.pluginId, version: i.version, status: i.status, settings: toStruct(i.settings),
  grantedPermissions: i.grantedPermissions, lastError: i.lastError ?? '', installedAt: toTimestamp(i.installedAt),
  backendUrl: i.backendUrl ?? '', backendStatus,
});

@Controller()
export class PluginStoreGrpcController {
  constructor(private readonly svc: LifecycleService, private readonly runtime: RuntimeService, private readonly registry: PluginRegistry) {}

  @GrpcMethod('PluginStoreService', 'ListAvailablePlugins')
  async list(r: { category?: string; search?: string }) {
    return { plugins: (await this.svc.listPackages(r.category || undefined, r.search || undefined)).map(pkgMsg) };
  }
  @GrpcMethod('PluginStoreService', 'GetPluginPackage')
  async get(r: { pluginId: string; version?: string }) { return { plugin: pkgMsg(await this.svc.getPackage(r.pluginId, r.version || undefined)) }; }
  @GrpcMethod('PluginStoreService', 'ListInstallations')
  async installations(r: { siteId: string }) {
    const rows = await this.svc.listInstallations(r.siteId);
    return { installations: await Promise.all(rows.map(async (i) => instMsg(i, await this.runtime.backendStatus(i)))) };
  }
  @GrpcMethod('PluginStoreService', 'InstallPlugin')
  async install(r: any) {
    const i = await this.svc.install({
      siteId: r.siteId, pluginId: r.pluginId, version: r.version, settings: fromStruct(r.settings), secrets: r.secrets ?? {},
      acceptedPermissions: r.acceptedPermissions ?? [], actor: actorOf(r.actor), backendUrl: r.backendUrl || undefined,
    });
    return { installation: instMsg(i) };
  }
  @GrpcMethod('PluginStoreService', 'ConfigurePlugin')
  async configure(r: any) {
    return { installation: instMsg(await this.svc.configure(r.installationId, fromStruct(r.settings), r.secrets ?? {}, actorOf(r.actor), r.backendUrl || undefined)) };
  }
  @GrpcMethod('PluginStoreService', 'SetPluginEnabled')
  async enable(r: { installationId: string; enabled: boolean }) { return { installation: instMsg(await this.svc.setEnabled(r.installationId, r.enabled)) }; }
  @GrpcMethod('PluginStoreService', 'UninstallPlugin')
  async uninstall(r: { installationId: string; actor?: any }) { await this.svc.uninstall(r.installationId, actorOf(r.actor)); return {}; }
  @GrpcMethod('PluginStoreService', 'GetInstallationLog')
  async log(r: { installationId: string }) {
    const steps = await this.svc.steps(r.installationId);
    return { steps: steps.map((s) => ({ operation: s.operation, contributionKey: s.contributionKey ?? '', status: s.status, detail: s.detail ?? '', startedAt: toTimestamp(s.startedAt) })) };
  }
  @GrpcMethod('PluginStoreService', 'SyncRegistry')
  sync() { return this.registry.syncRemote(); }
  @GrpcMethod('PluginStoreService', 'InvokePluginAction')
  async action(r: { installationId: string; action: string; input?: any; actor?: any }) {
    return { output: toStruct(await this.runtime.invokeAction(r.installationId, r.action, fromStruct(r.input), actorOf(r.actor))) };
  }
  @GrpcMethod('PluginStoreService', 'RenderBlock')
  async render(r: { siteId: string; blockType: string; props?: any; data?: any; locale?: string }) {
    return { html: await this.runtime.renderBlock(r.siteId, r.blockType, fromStruct(r.props), fromStruct(r.data).value ?? null, r.locale ?? '') };
  }
}
