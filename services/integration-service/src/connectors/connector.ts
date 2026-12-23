/**
 * Contrato interno de conector (estratégia). Cada conector sabe falar com um tipo de
 * sistema; o integration-service escolhe pelo connector_id da conexão. Novos conectores =
 * nova
 * classe registrada.
 */
export interface ConnectionContext {
  id: string;
  config: Record<string, unknown>;
  secret: (key: string) => string | undefined;
  allowedHosts: string[];
}

export interface ListQuery {
  filters: { field: string; operator: string; value: unknown }[];
  params: Record<string, string>;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface Connector {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly capabilities: string[];
  readonly configSchema: Record<string, unknown>;
  readonly secretKeys: string[];
  list(
    context: ConnectionContext,
    entity: string,
    query: ListQuery,
  ): Promise<{ items: unknown[]; total?: number; nextCursor?: string }>;
  get(
    context: ConnectionContext,
    entity: string,
    key: { id?: string; slug?: string },
  ): Promise<unknown | null>;
  test(
    context: ConnectionContext,
  ): Promise<{ ok: boolean; message: string; sample?: unknown }>;
}

export class ConnectorError extends Error {
  constructor(
    message: string,
    readonly retryable = true,
  ) {
    super(message);
  }
}
