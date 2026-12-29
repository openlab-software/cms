import { fromStruct, type ProtoStruct } from '@cms/service-kit';

/**
 * Converte respostas do proto-loader para JSON de API: Struct → objeto, Timestamp → ISO
 * 8601, enums sem prefixo (VERSION_STATUS_DRAFT → DRAFT), int64 em texto → número.
 */
export function plain(value: unknown): unknown {
  if (value == null) return value;
  if (Buffer.isBuffer(value)) return value.toString('base64');
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'string')
    return value.replace(/^(VERSION_STATUS|CONTENT_KIND|ROLE)_/, '');
  if (typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 2 && 'seconds' in record && 'nanos' in record) {
    const milliseconds =
      Number(record.seconds) * 1000 + Math.floor(Number(record.nanos) / 1e6);
    return milliseconds ? new Date(milliseconds).toISOString() : null;
  }
  if (
    keys.length === 1 &&
    keys[0] === 'fields' &&
    record.fields &&
    typeof record.fields === 'object'
  )
    return fromStruct(record as ProtoStruct);
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const item = record[key];
    out[key] =
      /^(sizeBytes|totalEstimate)$/.test(key) && typeof item === 'string'
        ? Number(item)
        : plain(item);
  }
  return out;
}
