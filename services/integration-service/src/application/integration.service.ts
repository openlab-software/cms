import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import jsonata from 'jsonata';
import { GrpcStatus, invalid, newId, notFound, rpcError } from '@cms/service-kit';
import { ConnectorError, type ConnectionContext, type Connector, type ListQuery } from '../connectors/connector.js';
import { GenericRestConnector } from '../connectors/generic-rest.connector.js';
import { DB, schema, type IntegrationDb } from '../infrastructure/db.js';
import { openSecret, sealSecret } from './secrets.js';

const { connector, connection, fieldMapping } = schema;
export type ConnectionRow = typeof connection.$inferSelect;

@Injectable()
export class IntegrationService {
  private readonly log = new Logger(IntegrationService.name);
  private readonly connectors = new Map<string, Connector>([[ 'generic-rest', new GenericRestConnector() ]]);
  private readonly compiled = new Map<string, ReturnType<typeof jsonata>>();

  constructor(@Inject(DB) private readonly db: IntegrationDb) {}

  /** Registra no banco os conectores embutidos no build. */
  async registerBuiltIns() {
    for (const c of this.connectors.values()) {
      const row = {
        id: c.id, name: c.name, version: c.version, contractVersion: '1', capabilities: c.capabilities,
        manifest: { configSchema: c.configSchema, secretKeys: c.secretKeys },
      };
      await this.db.insert(connector).values(row).onConflictDoUpdate({ target: connector.id, set: row });
    }
  }

  listConnectors() { return [...this.connectors.values()]; }

  /* ---------------- conexões ---------------- */

  async listConnections(siteId: string) {
    return this.db.select().from(connection).where(eq(connection.siteId, siteId));
  }

  async getConnection(id: string) {
    const [c] = await this.db.select().from(connection).where(eq(connection.id, id));
    if (!c) throw notFound('Conexão');
    return c;
  }

  async upsertConnection(input: {
    id?: string; siteId: string; connectorId: string; name: string; config: Record<string, unknown>;
    secretRefs: Record<string, string>; mode?: string; allowedHosts?: string[]; actor?: string;
  }) {
    if (!this.connectors.has(input.connectorId)) throw invalid(`Conector desconhecido: ${input.connectorId}`);
    const base = typeof input.config.baseUrl === 'string' ? input.config.baseUrl : null;
    let hosts = input.allowedHosts?.filter(Boolean) ?? [];
    if (!hosts.length && base) {
      try { hosts = [new URL(base).host]; } catch { throw invalid('baseUrl inválida'); }
    }
    const existing = input.id ? (await this.db.select().from(connection).where(eq(connection.id, input.id)))[0] : undefined;
    const prevSecrets = (existing?.secretRefs ?? {}) as Record<string, string>;
    const secrets: Record<string, string> = { ...prevSecrets };
    for (const [k, v] of Object.entries(input.secretRefs ?? {})) {
      if (v === '') delete secrets[k];
      else if (v !== '••••••') secrets[k] = sealSecret(v);
    }
    const values = {
      siteId: input.siteId, connectorId: input.connectorId, name: input.name, config: input.config, secretRefs: secrets,
      mode: (input.mode || existing?.mode || 'ACTIVE') as 'ACTIVE', allowedHosts: hosts, updatedAt: new Date(), updatedBy: input.actor,
    };
    if (existing) {
      await this.db.update(connection).set(values).where(eq(connection.id, existing.id));
      return this.getConnection(existing.id);
    }
    const id = input.id || newId();
    await this.db.insert(connection).values({ id, ...values, createdBy: input.actor });
    return this.getConnection(id);
  }

  async deleteConnection(id: string) {
    await this.db.delete(connection).where(eq(connection.id, id));
  }

  async setMode(id: string, mode: 'SIMULATION' | 'ACTIVE' | 'PAUSED') {
    await this.db.update(connection).set({ mode }).where(eq(connection.id, id));
    return this.getConnection(id);
  }

  private ctx(c: ConnectionRow): ConnectionContext {
    const refs = (c.secretRefs ?? {}) as Record<string, string>;
    return { id: c.id, config: c.config as Record<string, unknown>, allowedHosts: c.allowedHosts ?? [], secret: (k) => openSecret(refs[k]) };
  }

  private impl(c: ConnectionRow) {
    const impl = this.connectors.get(c.connectorId);
    if (!impl) throw rpcError(GrpcStatus.FAILED_PRECONDITION, `Conector ${c.connectorId} não instalado`);
    if (c.mode === 'PAUSED') throw rpcError(GrpcStatus.UNAVAILABLE, 'Conexão pausada');
    return impl;
  }

  async testConnection(id: string) {
    const c = await this.getConnection(id);
    const started = Date.now();
    try {
      const r = await this.impl(c).test(this.ctx(c));
      await this.health(c.id, r.ok ? 'HEALTHY' : 'DEGRADED', r.ok ? null : r.message);
      return { ...r, latencyMs: Date.now() - started };
    } catch (e) {
      await this.health(c.id, 'DOWN', (e as Error).message);
      return { ok: false, message: (e as Error).message, latencyMs: Date.now() - started };
    }
  }

  private async health(id: string, health: 'HEALTHY' | 'DEGRADED' | 'DOWN', error: string | null) {
    await this.db.update(connection).set({ health, lastError: error, ...(health === 'HEALTHY' ? { lastSuccessAt: new Date() } : {}) })
      .where(eq(connection.id, id)).catch(() => undefined);
  }

  /* ---------------- mapeamentos (JSONata) ---------------- */

  async getMapping(connectionId: string, entity: string, direction = 'INBOUND') {
    const [m] = await this.db.select().from(fieldMapping)
      .where(and(eq(fieldMapping.connectionId, connectionId), eq(fieldMapping.entity, entity), eq(fieldMapping.direction, direction as 'INBOUND'), eq(fieldMapping.isActive, true)))
      .orderBy(desc(fieldMapping.version)).limit(1);
    return m ?? null;
  }

  async saveMapping(input: { connectionId: string; entity: string; direction: string; expression: Record<string, string>; actor?: string }) {
    for (const [field, expr] of Object.entries(input.expression)) {
      try { jsonata(expr); } catch (e) { throw invalid(`Expressão inválida em ${field}: ${(e as Error).message}`); }
    }
    const current = await this.getMapping(input.connectionId, input.entity, input.direction);
    const version = (current?.version ?? 0) + 1;
    await this.db.transaction(async (tx) => {
      await tx.update(fieldMapping).set({ isActive: false })
        .where(and(eq(fieldMapping.connectionId, input.connectionId), eq(fieldMapping.entity, input.entity), eq(fieldMapping.direction, input.direction as 'INBOUND')));
      await tx.insert(fieldMapping).values({
        connectionId: input.connectionId, entity: input.entity, direction: input.direction as 'INBOUND', version, isActive: true,
        expression: input.expression, createdBy: input.actor,
      });
    });
    return this.getMapping(input.connectionId, input.entity, input.direction);
  }

  /** Aplica o mapeamento campo a campo: { campoCanônico: expressãoJSONata }. */
  async applyMapping(expression: Record<string, string> | null | undefined, source: unknown): Promise<Record<string, unknown>> {
    if (!expression || Object.keys(expression).length === 0) return (source ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [field, expr] of Object.entries(expression)) {
      let fn = this.compiled.get(expr);
      if (!fn) { fn = jsonata(expr); this.compiled.set(expr, fn); }
      const v = await fn.evaluate(source);
      if (v !== undefined) out[field] = Array.isArray(v) ? [...v] : v; // jsonata devolve arrays "sequence"
    }
    return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
  }

  /* ---------------- fonte de coleções (EXTERNAL) ---------------- */

  async listSourceItems(connectionId: string, entity: string, q: ListQuery) {
    const c = await this.getConnection(connectionId);
    const mapping = await this.getMapping(connectionId, entity);
    try {
      const r = await this.impl(c).list(this.ctx(c), entity, q);
      const items = await Promise.all(r.items.map((i) => this.applyMapping(mapping?.expression as Record<string, string>, i)));
      void this.health(c.id, 'HEALTHY', null);
      return { items, total: r.total, nextCursor: r.nextCursor };
    } catch (e) {
      throw this.fail(c, entity, e);
    }
  }

  async getSourceItem(connectionId: string, entity: string, key: { id?: string; slug?: string }) {
    const c = await this.getConnection(connectionId);
    const mapping = await this.getMapping(connectionId, entity);
    try {
      const raw = await this.impl(c).get(this.ctx(c), entity, key);
      if (raw == null) throw notFound('Item na origem');
      return this.applyMapping(mapping?.expression as Record<string, string>, raw);
    } catch (e) {
      if ((e as { error?: { code?: number } })?.error?.code === GrpcStatus.NOT_FOUND) throw e;
      throw this.fail(c, entity, e);
    }
  }

  private fail(c: ConnectionRow, entity: string, e: unknown) {
    const msg = (e as Error).message;
    this.log.warn(`Conexão ${c.name} (${entity}): ${msg}`);
    void this.health(c.id, 'DEGRADED', msg);
    if (e instanceof ConnectorError) return rpcError(e.retryable ? GrpcStatus.UNAVAILABLE : GrpcStatus.FAILED_PRECONDITION, msg);
    return e;
  }
}
