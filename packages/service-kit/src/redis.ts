import { Redis } from 'ioredis';

let redis: Redis | null | undefined;
/** Redis compartilhado (cache). Sem REDIS_URL, retorna null e o chamador segue sem cache. */
export function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const url = process.env.REDIS_URL;
  redis = url ? new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2, enableOfflineQueue: false }) : null;
  redis?.on('error', () => undefined); // o cache é opcional: erros não derrubam o serviço
  return redis;
}

/** Lê do cache ou calcula. Erros de Redis viram "sem cache". */
export async function cached<T>(key: string, ttlSeconds: number, compute: () => Promise<T>): Promise<{ value: T; fromCache: boolean }> {
  const r = getRedis();
  if (r && ttlSeconds > 0) {
    try {
      const hit = await r.get(key);
      if (hit != null) return { value: JSON.parse(hit) as T, fromCache: true };
    } catch { /* segue sem cache */ }
  }
  const value = await compute();
  if (r && ttlSeconds > 0) r.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => undefined);
  return { value, fromCache: false };
}
