import { Logger } from '@nestjs/common';
import { Kafka, logLevel, Partitioners, type Producer } from 'kafkajs';
import type pg from 'pg';
import { envList } from './env.js';
import { newId } from './ids.js';

export interface OutboxMessage {
  aggregateType: string;
  aggregateId: string;
  type: string;
  payload: Record<string, unknown>;
}

/** Insere um evento na outbox do schema, dentro da transação do chamador (client pg ou Drizzle tx.execute). */
export async function enqueueOutbox(client: pg.PoolClient | pg.Pool, schema: string, m: OutboxMessage) {
  await client.query(
    `insert into "${schema}"."outbox_event"(id, aggregate_type, aggregate_id, type, payload) values ($1,$2,$3,$4,$5)`,
    [newId(), m.aggregateType, m.aggregateId, m.type, JSON.stringify(m.payload)],
  );
}

/**
 * Publicador da outbox por polling (MVP; Debezium entra depois). Lê eventos pendentes com
 * FOR UPDATE SKIP LOCKED, envia ao tópico cms.<schema>.events e marca como publicados.
 * Sem KAFKA_BROKERS, fica desligado e os eventos permanecem na outbox.
 */
export class OutboxRelay {
  private readonly log = new Logger('OutboxRelay');
  private producer?: Producer;
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly pool: pg.Pool, private readonly schemas: string[], private readonly clientId: string) {}

  async start(intervalMs = 1000) {
    const brokers = envList('KAFKA_BROKERS');
    if (brokers.length === 0) {
      this.log.warn('KAFKA_BROKERS vazio: publicação de eventos desligada');
      return;
    }
    this.producer = new Kafka({ clientId: this.clientId, brokers, retry: { retries: 5 }, logLevel: logLevel.NOTHING })
      .producer({ allowAutoTopicCreation: true, createPartitioner: Partitioners.DefaultPartitioner });
    void this.connectWithRetry().then(() => { this.timer = setInterval(() => void this.tick(), intervalMs); });
  }

  /** Tenta conectar indefinidamente (Kafka pode subir depois do serviço); nunca derruba o processo. */
  private async connectWithRetry() {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.producer!.connect();
        this.log.log('Conectado ao Kafka');
        return;
      } catch (e) {
        if (attempt % 10 === 1) this.log.warn(`Kafka indisponível (tentativa ${attempt}): ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, Math.min(30_000, 2000 * attempt)));
      }
    }
  }

  private async tick() {
    if (this.running || !this.producer) return;
    this.running = true;
    try {
      for (const schema of this.schemas) await this.flush(schema);
    } catch (e) {
      this.log.error(`Falha ao publicar outbox: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async flush(schema: string) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const { rows } = await client.query(
        `select id, aggregate_type, aggregate_id, type, payload, occurred_at from "${schema}"."outbox_event"
          where published_at is null order by occurred_at limit 100 for update skip locked`,
      );
      if (rows.length > 0) {
        await this.producer!.send({
          topic: `cms.${schema}.events`,
          messages: rows.map((r) => ({
            key: r.aggregate_id,
            value: JSON.stringify({
              id: r.id, type: r.type, aggregateType: r.aggregate_type, aggregateId: r.aggregate_id,
              occurredAt: r.occurred_at, payload: r.payload,
            }),
            headers: { 'event-type': r.type, 'event-id': r.id },
          })),
        });
        await client.query(`update "${schema}"."outbox_event" set published_at = now(), attempts = attempts + 1 where id = any($1)`,
          [rows.map((r) => r.id)]);
      }
      await client.query('commit');
    } catch (e) {
      await client.query('rollback').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    await this.producer?.disconnect().catch(() => undefined);
  }
}
