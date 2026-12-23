import { fromStruct, type ProtoStruct } from '@cms/service-kit';

/**
 * Converte respostas do proto-loader para JSON de API: Struct → objeto, Timestamp → ISO 8601,
 * enums sem prefixo (VERSION_STATUS_DRAFT → DRAFT), int64 em texto → número.
 */
export function plain(v: unknown): unknown {
  if (v == null) return v;
  if (Buffer.isBuffer(v)) return v.toString('base64');
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === 'string') return v.replace(/^(VERSION_STATUS|CONTENT_KIND)_/, '');
  if (typeof v !== 'object') return v;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 2 && 'seconds' in o && 'nanos' in o) {
    const ms = Number(o.seconds) * 1000 + Math.floor(Number(o.nanos) / 1e6);
    return ms ? new Date(ms).toISOString() : null;
  }
  if (keys.length === 1 && keys[0] === 'fields' && o.fields && typeof o.fields === 'object') return fromStruct(o as ProtoStruct);
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const x = o[k];
    out[k] = /^(sizeBytes|totalEstimate)$/.test(k) && typeof x === 'string' ? Number(x) : plain(x);
  }
  return out;
}
