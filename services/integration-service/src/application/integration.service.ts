import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import jsonata from 'jsonata';
import { GrpcStatus, invalid, newId, notFound, rpcError } from '@cms/service-kit';
import {
  ConnectorError,
  type ConnectionContext,
  type Connector,
  type ListQuery,
} from '#connectors/connector.js';
import { GenericRestConnector } from '#connectors/generic-rest.connector.js';
import { DB, schema, type IntegrationDb } from '#infrastructure/db.js';
import { openSecret, sealSecret } from './secrets.js';

const { connector, connection, fieldMapping } = schema;
export type ConnectionRow = typeof connection.$inferSelect;

@Injectable()
export class IntegrationService {
  private readonly log = new Logger(IntegrationService.name);
  private readonly connectors = new Map<string, Connector>([
    ['generic-rest', new GenericRestConnector()],
  ]);
  private readonly compiled = new Map<string, ReturnType<typeof jsonata>>();

  constructor(@Inject(DB) private readonly db: IntegrationDb) {}

  /** Registra no banco os conectores embutidos no build. */
  async registerBuiltIns() {
    for (const candidate of this.connectors.values()) {
      const row = {
        id: candidate.id,
        name: candidate.name,
        version: candidate.version,
        contractVersion: '1',
        capabilities: candidate.capabilities,
        manifest: {
          configSchema: candidate.configSchema,
          secretKeys: candidate.secretKeys,
        },
      };
      await this.db
        .insert(connector)
        .values(row)
        .onConflictDoUpdate({ target: connector.id, set: row });
    }
  }

  listConnectors() {
    return [...this.connectors.values()];
  }

  /* ---------------- conexões ---------------- */

  async listConnections(siteId: string) {
    return this.db.select().from(connection).where(eq(connection.siteId, siteId));
  }

  async getConnection(id: string) {
    const [connectionRow] = await this.db
      .select()
      .from(connection)
      .where(eq(connection.id, id));
    if (!connectionRow) throw notFound('Conexão');
    return connectionRow;
  }

  async upsertConnection(input: {
    id?: string;
    siteId: string;
    connectorId: string;
    name: string;
    config: Record<string, unknown>;
    secretRefs: Record<string, string>;
    mode?: string;
    allowedHosts?: string[];
    actor?: string;
  }) {
    if (!this.connectors.has(input.connectorId))
      throw invalid(`Conector desconhecido: ${input.connectorId}`);
    const base = typeof input.config.baseUrl === 'string' ? input.config.baseUrl : null;
    let hosts = input.allowedHosts?.filter(Boolean) ?? [];
    if (!hosts.length && base) {
      try {
        hosts = [new URL(base).host];
      } catch {
        throw invalid('baseUrl inválida');
      }
    }
    const existing = input.id
      ? (await this.db.select().from(connection).where(eq(connection.id, input.id)))[0]
      : undefined;
    const previousSecrets = (existing?.secretRefs ?? {}) as Record<string, string>;
    const secrets: Record<string, string> = { ...previousSecrets };
    for (const [key, value] of Object.entries(input.secretRefs ?? {})) {
      if (value === '') delete secrets[key];
      else if (value !== '••••••') secrets[key] = sealSecret(value);
    }
    const values = {
      siteId: input.siteId,
      connectorId: input.connectorId,
      name: input.name,
      config: input.config,
      secretRefs: secrets,
      mode: (input.mode || existing?.mode || 'ACTIVE') as 'ACTIVE',
      allowedHosts: hosts,
      updatedAt: new Date(),
      updatedBy: input.actor,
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

  private connectionContext(connectionRow: ConnectionRow): ConnectionContext {
    const refs = (connectionRow.secretRefs ?? {}) as Record<string, string>;
    return {
      id: connectionRow.id,
      config: connectionRow.config as Record<string, unknown>,
      allowedHosts: connectionRow.allowedHosts ?? [],
      secret: (secretName) => openSecret(refs[secretName]),
    };
  }

  private connectorFor(connectionRow: ConnectionRow) {
    const connector = this.connectors.get(connectionRow.connectorId);
    if (!connector)
      throw rpcError(
        GrpcStatus.FAILED_PRECONDITION,
        `Conector ${connectionRow.connectorId} não instalado`,
      );
    if (connectionRow.mode === 'PAUSED')
      throw rpcError(GrpcStatus.UNAVAILABLE, 'Conexão pausada');
    return connector;
  }

  async testConnection(id: string) {
    const connectionRow = await this.getConnection(id);
    const started = Date.now();
    try {
      const result = await this.connectorFor(connectionRow).test(
        this.connectionContext(connectionRow),
      );
      await this.health(
        connectionRow.id,
        result.ok ? 'HEALTHY' : 'DEGRADED',
        result.ok ? null : result.message,
      );
      return { ...result, latencyMs: Date.now() - started };
    } catch (error) {
      await this.health(connectionRow.id, 'DOWN', (error as Error).message);
      return {
        ok: false,
        message: (error as Error).message,
        latencyMs: Date.now() - started,
      };
    }
  }

  private async health(
    id: string,
    health: 'HEALTHY' | 'DEGRADED' | 'DOWN',
    error: string | null,
  ) {
    await this.db
      .update(connection)
      .set({
        health,
        lastError: error,
        ...(health === 'HEALTHY' ? { lastSuccessAt: new Date() } : {}),
      })
      .where(eq(connection.id, id))
      .catch(() => undefined);
  }

  /* ---------------- mapeamentos (JSONata) ---------------- */

  async getMapping(connectionId: string, entity: string, direction = 'INBOUND') {
    const [mappingRow] = await this.db
      .select()
      .from(fieldMapping)
      .where(
        and(
          eq(fieldMapping.connectionId, connectionId),
          eq(fieldMapping.entity, entity),
          eq(fieldMapping.direction, direction as 'INBOUND'),
          eq(fieldMapping.isActive, true),
        ),
      )
      .orderBy(desc(fieldMapping.version))
      .limit(1);
    return mappingRow ?? null;
  }

  async saveMapping(input: {
    connectionId: string;
    entity: string;
    direction: string;
    expression: Record<string, string>;
    actor?: string;
  }) {
    for (const [field, fieldExpression] of Object.entries(input.expression)) {
      try {
        jsonata(fieldExpression);
      } catch (error) {
        throw invalid(`Expressão inválida em ${field}: ${(error as Error).message}`);
      }
    }
    const current = await this.getMapping(
      input.connectionId,
      input.entity,
      input.direction,
    );
    const version = (current?.version ?? 0) + 1;
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(fieldMapping)
        .set({ isActive: false })
        .where(
          and(
            eq(fieldMapping.connectionId, input.connectionId),
            eq(fieldMapping.entity, input.entity),
            eq(fieldMapping.direction, input.direction as 'INBOUND'),
          ),
        );
      await transaction.insert(fieldMapping).values({
        connectionId: input.connectionId,
        entity: input.entity,
        direction: input.direction as 'INBOUND',
        version,
        isActive: true,
        expression: input.expression,
        createdBy: input.actor,
      });
    });
    return this.getMapping(input.connectionId, input.entity, input.direction);
  }

  /** Aplica o mapeamento campo a campo: { campoCanônico: expressãoJSONata }. */
  async applyMapping(
    expression: Record<string, string> | null | undefined,
    source: unknown,
  ): Promise<Record<string, unknown>> {
    if (!expression || Object.keys(expression).length === 0)
      return (source ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [field, fieldExpression] of Object.entries(expression)) {
      let compiled = this.compiled.get(fieldExpression);
      if (!compiled) {
        compiled = jsonata(fieldExpression);
        this.compiled.set(fieldExpression, compiled);
      }
      const mapped = await compiled.evaluate(source);
      // jsonata devolve arrays "sequence"
      if (mapped !== undefined) out[field] = Array.isArray(mapped) ? [...mapped] : mapped;
    }
    return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
  }

  /* ---------------- fonte de coleções (EXTERNAL) ---------------- */

  async listSourceItems(connectionId: string, entity: string, query: ListQuery) {
    const connectionRow = await this.getConnection(connectionId);
    const mapping = await this.getMapping(connectionId, entity);
    try {
      const result = await this.connectorFor(connectionRow).list(
        this.connectionContext(connectionRow),
        entity,
        query,
      );
      const items = await Promise.all(
        result.items.map((item) =>
          this.applyMapping(mapping?.expression as Record<string, string>, item),
        ),
      );
      void this.health(connectionRow.id, 'HEALTHY', null);
      return { items, total: result.total, nextCursor: result.nextCursor };
    } catch (error) {
      throw this.fail(connectionRow, entity, error);
    }
  }

  async getSourceItem(
    connectionId: string,
    entity: string,
    key: { id?: string; slug?: string },
  ) {
    const connectionRow = await this.getConnection(connectionId);
    const mapping = await this.getMapping(connectionId, entity);
    try {
      const raw = await this.connectorFor(connectionRow).get(
        this.connectionContext(connectionRow),
        entity,
        key,
      );
      if (raw == null) throw notFound('Item na origem');
      return this.applyMapping(mapping?.expression as Record<string, string>, raw);
    } catch (error) {
      if ((error as { error?: { code?: number } })?.error?.code === GrpcStatus.NOT_FOUND)
        throw error;
      throw this.fail(connectionRow, entity, error);
    }
  }

  private fail(connectionRow: ConnectionRow, entity: string, error: unknown) {
    const message = (error as Error).message;
    this.log.warn(`Conexão ${connectionRow.name} (${entity}): ${message}`);
    void this.health(connectionRow.id, 'DEGRADED', message);
    if (error instanceof ConnectorError)
      return rpcError(
        error.retryable ? GrpcStatus.UNAVAILABLE : GrpcStatus.FAILED_PRECONDITION,
        message,
      );
    return error;
  }
}
