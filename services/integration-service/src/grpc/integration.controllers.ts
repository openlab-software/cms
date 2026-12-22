import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { fromStruct, invalid, toStruct, toTimestamp } from '@cms/service-kit';
import { IntegrationService, type ConnectionRow } from '../application/integration.service.js';
import { maskSecrets } from '../application/secrets.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
const actorOf = (a?: { id?: string; displayName?: string }) => a?.displayName || a?.id || undefined;

const connMsg = (c: ConnectionRow) => ({
  id: c.id, siteId: c.siteId, connectorId: c.connectorId, name: c.name, config: toStruct(c.config as Record<string, unknown>),
  secretRefs: maskSecrets((c.secretRefs ?? {}) as Record<string, string>), mode: c.mode, allowedHosts: c.allowedHosts,
  health: c.health, lastSuccessAt: toTimestamp(c.lastSuccessAt), lastError: c.lastError ?? '',
});

@Controller()
export class ConnectorGrpcController {
  constructor(private readonly svc: IntegrationService) {}
  @GrpcMethod('ConnectorService', 'ListConnectors')
  list() {
    return { connectors: this.svc.listConnectors().map((c) => ({
      id: c.id, name: c.name, version: c.version, capabilities: c.capabilities, configSchema: toStruct(c.configSchema), secretKeys: c.secretKeys,
    })) };
  }
}

@Controller()
export class ConnectionGrpcController {
  constructor(private readonly svc: IntegrationService) {}
  @GrpcMethod('ConnectionService', 'ListConnections')
  async list(r: { siteId: string }) { return { connections: (await this.svc.listConnections(r.siteId)).map(connMsg) }; }
  @GrpcMethod('ConnectionService', 'GetConnection')
  async get(r: { connectionId: string }) { return { connection: connMsg(await this.svc.getConnection(r.connectionId)) }; }
  @GrpcMethod('ConnectionService', 'UpsertConnection')
  async upsert(r: { connection: any; actor?: any }) {
    const c = r.connection;
    if (!c?.siteId) throw invalid('site_id obrigatório');
    const saved = await this.svc.upsertConnection({
      id: c.id || undefined, siteId: c.siteId, connectorId: c.connectorId, name: c.name, config: fromStruct(c.config),
      secretRefs: c.secretRefs ?? {}, mode: c.mode || undefined, allowedHosts: c.allowedHosts, actor: actorOf(r.actor),
    });
    return { connection: connMsg(saved) };
  }
  @GrpcMethod('ConnectionService', 'DeleteConnection')
  async remove(r: { connectionId: string }) { await this.svc.deleteConnection(r.connectionId); return {}; }
  @GrpcMethod('ConnectionService', 'TestConnection')
  async test(r: { connectionId: string }) {
    const t = await this.svc.testConnection(r.connectionId);
    return { ok: t.ok, message: t.message, latencyMs: t.latencyMs, sample: toStruct((t as { sample?: Record<string, unknown> }).sample ?? {}) };
  }
  @GrpcMethod('ConnectionService', 'SetConnectionMode')
  async mode(r: { connectionId: string; mode: any }) { return { connection: connMsg(await this.svc.setMode(r.connectionId, r.mode)) }; }
}

@Controller()
export class MappingGrpcController {
  constructor(private readonly svc: IntegrationService) {}
  private msg(m: any) {
    return m && { connectionId: m.connectionId, entity: m.entity, direction: m.direction, version: m.version, expression: toStruct(m.expression) };
  }
  @GrpcMethod('MappingService', 'GetMapping')
  async get(r: { connectionId: string; entity: string; direction?: string }) {
    return { mapping: this.msg(await this.svc.getMapping(r.connectionId, r.entity, r.direction || 'INBOUND')) };
  }
  @GrpcMethod('MappingService', 'SaveMapping')
  async save(r: { mapping: any; actor?: any }) {
    const m = r.mapping;
    const saved = await this.svc.saveMapping({
      connectionId: m.connectionId, entity: m.entity, direction: m.direction || 'INBOUND',
      expression: fromStruct(m.expression) as Record<string, string>, actor: actorOf(r.actor),
    });
    return { mapping: this.msg(saved) };
  }
  @GrpcMethod('MappingService', 'PreviewMapping')
  async preview(r: { expression: any; samplePayload: any }) {
    try {
      const result = await this.svc.applyMapping(fromStruct(r.expression) as Record<string, string>, fromStruct(r.samplePayload));
      return { result: toStruct(result), errors: [] };
    } catch (e) {
      return { result: toStruct({}), errors: [{ field: '', code: 'MAPPING_ERROR', message: (e as Error).message }] };
    }
  }
}

@Controller()
export class CollectionSourceGrpcController {
  constructor(private readonly svc: IntegrationService) {}
  @GrpcMethod('CollectionSourceService', 'ListSourceItems')
  async list(r: { connectionId: string; entity: string; query: any; locale?: string; page?: { limit?: number; cursor?: string } }) {
    const q = fromStruct(r.query) as { filters?: any[]; params?: Record<string, string>; search?: string };
    const res = await this.svc.listSourceItems(r.connectionId, r.entity, {
      filters: q.filters ?? [], params: q.params ?? {}, search: q.search, limit: r.page?.limit ?? 20, cursor: r.page?.cursor || undefined,
    });
    return { items: res.items.map((i) => toStruct(i)), pageInfo: { nextCursor: res.nextCursor ?? '', totalEstimate: String(res.total ?? res.items.length) } };
  }
  @GrpcMethod('CollectionSourceService', 'GetSourceItem')
  async get(r: { connectionId: string; entity: string; externalId?: string; slug?: string }) {
    const item = await this.svc.getSourceItem(r.connectionId, r.entity, { id: r.externalId || undefined, slug: r.slug || undefined });
    return { item: toStruct(item) };
  }
}
