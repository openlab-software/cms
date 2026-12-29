import { requestSite, siteOfRow, type AccessRules } from '@cms/service-kit';
import { schema, type IntegrationDb } from '#infrastructure/db.js';

export function integrationAccess(db: IntegrationDb): AccessRules {
  const connectionSite = siteOfRow(db, schema.connection);
  const byConnection = async ({ connectionId }: { connectionId: string }) =>
    (await connectionSite(connectionId)) ?? null;
  return {
    // catálogo de tipos de conexão, igual para todos os sites
    'ConnectorService.ListConnectors': 'signed-in',
    'ConnectionService.ListConnections': requestSite,
    'ConnectionService.TestConnection': byConnection,
    'MappingService.GetMapping': byConnection,
    'MappingService.SaveMapping': async ({ mapping }) =>
      (await connectionSite(mapping?.connectionId)) ?? null,
    // só transforma o exemplo enviado, sem ler nenhuma conexão
    'MappingService.PreviewMapping': 'signed-in',
  };
}
