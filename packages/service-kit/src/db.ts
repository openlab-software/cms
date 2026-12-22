import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { env, envInt } from './env.js';

export type Db<S extends Record<string, unknown>> = NodePgDatabase<S> & { $client: pg.Pool };

/** Pool + Drizzle. Todos os serviços usam o mesmo Postgres no MVP, cada um no(s) seu(s) schema(s). */
export function createDb<S extends Record<string, unknown>>(schema: S): Db<S> {
  const pool = new pg.Pool({ connectionString: env('DATABASE_URL'), max: envInt('DB_POOL_MAX', 10) });
  return drizzle(pool, { schema }) as Db<S>;
}

/**
 * Aplica as migrações do serviço no boot. A tabela de controle fica num schema próprio
 * (ex.: drizzle_content), para que serviços diferentes não disputem a mesma tabela.
 */
export async function runMigrations(db: Db<Record<string, unknown>>, migrationsFolder: string, service: string) {
  const lockKey = Array.from(service).reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  const client = await db.$client.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [lockKey]); // várias réplicas subindo ao mesmo tempo
    await migrate(db, { migrationsFolder, migrationsSchema: `drizzle_${service.replace(/-service$/, '').replace(/-/g, '_')}` });
  } finally {
    await client.query('select pg_advisory_unlock($1)', [lockKey]).catch(() => undefined);
    client.release();
  }
}
