import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import postgres from 'pg';
import { env, envInt } from './env.js';

export type Db<Schema extends Record<string, unknown>> = NodePgDatabase<Schema> & {
  $client: postgres.Pool;
};

/**
 * Pool + Drizzle. Todos os serviços usam o mesmo Postgres, cada um no(s) seu(s)
 * schema(s).
 */
export function createDb<Schema extends Record<string, unknown>>(
  schema: Schema,
): Db<Schema> {
  const pool = new postgres.Pool({
    connectionString: env('DATABASE_URL'),
    max: envInt('DB_POOL_MAX', 10),
  });
  return drizzle(pool, { schema }) as Db<Schema>;
}

/**
 * Aplica as migrações do serviço no boot. A tabela de controle fica num schema próprio
 * (ex.: drizzle_content), para que serviços diferentes não disputem a mesma tabela.
 */
export async function runMigrations(
  db: Db<Record<string, unknown>>,
  migrationsFolder: string,
  service: string,
) {
  const lockKey = Array.from(service).reduce(
    (hash, character) => (hash * 31 + character.charCodeAt(0)) | 0,
    7,
  );
  const client = await db.$client.connect();
  try {
    // várias réplicas subindo ao mesmo tempo
    await client.query('select pg_advisory_lock($1)', [lockKey]);
    await migrate(db, {
      migrationsFolder,
      migrationsSchema: `drizzle_${service.replace(/-service$/, '').replace(/-/g, '_')}`,
    });
  } finally {
    await client.query('select pg_advisory_unlock($1)', [lockKey]).catch(() => undefined);
    client.release();
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

/**
 * Site dono de uma linha, para as regras de acesso: `undefined` se o id não veio e `null`
 * se ele não existe.
 */
export const siteOfRow =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (db: any, table: any) =>
    async (id?: string): Promise<string | null | undefined> => {
      if (!id) return undefined;
      if (!isUuid(id)) return null;
      const [row] = await db
        .select({ siteId: table.siteId })
        .from(table)
        .where(eq(table.id, id));
      return row?.siteId ?? null;
    };
