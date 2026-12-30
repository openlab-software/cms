import { requestSite, siteOfRow, type AccessRules } from '@cms/service-kit';
import { schema, type PluginDb } from '#infrastructure/db.js';

export function pluginAccess(db: PluginDb): AccessRules {
  const byInstallation = async ({ installationId }: { installationId: string }) =>
    (await siteOfRow(db, schema.installation)(installationId)) ?? null;
  return {
    // a loja é a mesma para todos os sites
    'PluginStoreService.ListAvailablePlugins': 'signed-in',
    'PluginStoreService.GetPluginPackage': 'signed-in',
    'PluginStoreService.SyncRegistry': 'signed-in',
    'PluginStoreService.ListInstallations': requestSite,
    'PluginStoreService.InstallPlugin': requestSite,
    'PluginStoreService.ConfigurePlugin': byInstallation,
    'PluginStoreService.SetPluginEnabled': byInstallation,
    'PluginStoreService.UninstallPlugin': byInstallation,
    'PluginStoreService.GetInstallationLog': byInstallation,
    'PluginStoreService.InvokePluginAction': byInstallation,
    'PluginStoreService.InvokePublicAction': 'public',
    'PluginStoreService.RenderBlock': requestSite,
  };
}
