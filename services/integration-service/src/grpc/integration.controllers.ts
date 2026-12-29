import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { fromStruct, invalid, toStruct, toTimestamp } from '@cms/service-kit';
import {
  IntegrationService,
  type ConnectionRow,
} from '#application/integration.service.js';
import { maskSecrets } from '#application/secrets.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (actor?: { id?: string; displayName?: string }) =>
  actor?.id || actor?.displayName || undefined;

const connectionMessage = (connection: ConnectionRow) => ({
  id: connection.id,
  siteId: connection.siteId,
  connectorId: connection.connectorId,
  name: connection.name,
  config: toStruct(connection.config as Record<string, unknown>),
  secretRefs: maskSecrets((connection.secretRefs ?? {}) as Record<string, string>),
  mode: connection.mode,
  allowedHosts: connection.allowedHosts,
  health: connection.health,
  lastSuccessAt: toTimestamp(connection.lastSuccessAt),
  lastError: connection.lastError ?? '',
});

@Controller()
export class ConnectorGrpcController {
  constructor(private readonly service: IntegrationService) {}
  @GrpcMethod('ConnectorService', 'ListConnectors')
  list() {
    return {
      connectors: this.service.listConnectors().map((connector) => ({
        id: connector.id,
        name: connector.name,
        version: connector.version,
        capabilities: connector.capabilities,
        configSchema: toStruct(connector.configSchema),
        secretKeys: connector.secretKeys,
      })),
    };
  }
}

@Controller()
export class ConnectionGrpcController {
  constructor(private readonly service: IntegrationService) {}
  @GrpcMethod('ConnectionService', 'ListConnections')
  async list(request: { siteId: string }) {
    return {
      connections: (await this.service.listConnections(request.siteId)).map(
        connectionMessage,
      ),
    };
  }
  @GrpcMethod('ConnectionService', 'GetConnection')
  async get(request: { connectionId: string }) {
    return {
      connection: connectionMessage(
        await this.service.getConnection(request.connectionId),
      ),
    };
  }
  @GrpcMethod('ConnectionService', 'UpsertConnection')
  async upsert(request: { connection: any; actor?: any }) {
    const connection = request.connection;
    if (!connection?.siteId) throw invalid('site_id obrigatório');
    const saved = await this.service.upsertConnection({
      id: connection.id || undefined,
      siteId: connection.siteId,
      connectorId: connection.connectorId,
      name: connection.name,
      config: fromStruct(connection.config),
      secretRefs: connection.secretRefs ?? {},
      mode: connection.mode || undefined,
      allowedHosts: connection.allowedHosts,
      actor: actorOf(request.actor),
    });
    return { connection: connectionMessage(saved) };
  }
  @GrpcMethod('ConnectionService', 'DeleteConnection')
  async remove(request: { connectionId: string }) {
    await this.service.deleteConnection(request.connectionId);
    return {};
  }
  @GrpcMethod('ConnectionService', 'TestConnection')
  async test(request: { connectionId: string }) {
    const result = await this.service.testConnection(request.connectionId);
    return {
      ok: result.ok,
      message: result.message,
      latencyMs: result.latencyMs,
      sample: toStruct((result as { sample?: Record<string, unknown> }).sample ?? {}),
    };
  }
  @GrpcMethod('ConnectionService', 'SetConnectionMode')
  async mode(request: { connectionId: string; mode: any }) {
    return {
      connection: connectionMessage(
        await this.service.setMode(request.connectionId, request.mode),
      ),
    };
  }
}

@Controller()
export class MappingGrpcController {
  constructor(private readonly service: IntegrationService) {}
  private toMessage(mapping: any) {
    return (
      mapping && {
        connectionId: mapping.connectionId,
        entity: mapping.entity,
        direction: mapping.direction,
        version: mapping.version,
        expression: toStruct(mapping.expression),
      }
    );
  }
  @GrpcMethod('MappingService', 'GetMapping')
  async get(request: { connectionId: string; entity: string; direction?: string }) {
    return {
      mapping: this.toMessage(
        await this.service.getMapping(
          request.connectionId,
          request.entity,
          request.direction || 'INBOUND',
        ),
      ),
    };
  }
  @GrpcMethod('MappingService', 'SaveMapping')
  async save(request: { mapping: any; actor?: any }) {
    const mapping = request.mapping;
    const saved = await this.service.saveMapping({
      connectionId: mapping.connectionId,
      entity: mapping.entity,
      direction: mapping.direction || 'INBOUND',
      expression: fromStruct(mapping.expression) as Record<string, string>,
      actor: actorOf(request.actor),
    });
    return { mapping: this.toMessage(saved) };
  }
  @GrpcMethod('MappingService', 'PreviewMapping')
  async preview(request: { expression: any; samplePayload: any }) {
    try {
      const result = await this.service.applyMapping(
        fromStruct(request.expression) as Record<string, string>,
        fromStruct(request.samplePayload),
      );
      return { result: toStruct(result), errors: [] };
    } catch (error) {
      return {
        result: toStruct({}),
        errors: [{ field: '', code: 'MAPPING_ERROR', message: (error as Error).message }],
      };
    }
  }
}

@Controller()
export class CollectionSourceGrpcController {
  constructor(private readonly service: IntegrationService) {}
  @GrpcMethod('CollectionSourceService', 'ListSourceItems')
  async list(request: {
    connectionId: string;
    entity: string;
    query: any;
    locale?: string;
    page?: { limit?: number; cursor?: string };
  }) {
    const query = fromStruct(request.query) as {
      filters?: any[];
      params?: Record<string, string>;
      search?: string;
    };
    const result = await this.service.listSourceItems(
      request.connectionId,
      request.entity,
      {
        filters: query.filters ?? [],
        params: query.params ?? {},
        search: query.search,
        limit: request.page?.limit ?? 20,
        cursor: request.page?.cursor || undefined,
      },
    );
    return {
      items: result.items.map((item) => toStruct(item)),
      pageInfo: {
        nextCursor: result.nextCursor ?? '',
        totalEstimate: String(result.total ?? result.items.length),
      },
    };
  }
  @GrpcMethod('CollectionSourceService', 'GetSourceItem')
  async get(request: {
    connectionId: string;
    entity: string;
    externalId?: string;
    slug?: string;
  }) {
    const item = await this.service.getSourceItem(request.connectionId, request.entity, {
      id: request.externalId || undefined,
      slug: request.slug || undefined,
    });
    return { item: toStruct(item) };
  }
}
