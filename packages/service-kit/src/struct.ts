/**
 * Conversões entre objetos JS e os tipos bem conhecidos do protobuf, no formato do
 * @grpc/proto-loader (Struct = { fields }, Value = { stringValue | numberValue | ... },
 * Timestamp =
 * { seconds, nanos
 * }).
 */
export type ProtoValue = {
  nullValue?: 'NULL_VALUE' | number;
  numberValue?: number;
  stringValue?: string;
  boolValue?: boolean;
  structValue?: ProtoStruct;
  listValue?: { values?: ProtoValue[] };
  kind?: string;
};
export type ProtoStruct = { fields?: Record<string, ProtoValue> };
export type ProtoTimestamp = { seconds: string | number; nanos: number };

export function toValue(value: unknown): ProtoValue {
  if (value === null || value === undefined) return { nullValue: 'NULL_VALUE' };
  if (typeof value === 'number') return { numberValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { boolValue: value };
  if (Array.isArray(value)) return { listValue: { values: value.map(toValue) } };
  if (value instanceof Date) return { stringValue: value.toISOString() };
  if (typeof value === 'object')
    return { structValue: toStruct(value as Record<string, unknown>) };
  return { stringValue: String(value) };
}

export function toStruct(
  record: Record<string, unknown> | null | undefined,
): ProtoStruct {
  const fields: Record<string, ProtoValue> = {};
  for (const [key, value] of Object.entries(record ?? {}))
    if (value !== undefined) fields[key] = toValue(value);
  return { fields };
}

export function fromValue(value: ProtoValue | null | undefined): unknown {
  if (!value) return null;
  const kind =
    value.kind ??
    Object.keys(value).find((key) => key.endsWith('Value') || key === 'listValue');
  switch (kind) {
    case 'numberValue':
      return value.numberValue;
    case 'stringValue':
      return value.stringValue;
    case 'boolValue':
      return value.boolValue;
    case 'structValue':
      return fromStruct(value.structValue);
    case 'listValue':
      return (value.listValue?.values ?? []).map(fromValue);
    default:
      return null;
  }
}

export function fromStruct(
  struct: ProtoStruct | null | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(struct?.fields ?? {}))
    out[key] = fromValue(value);
  return out;
}

export const toTimestamp = (date: Date | null | undefined): ProtoTimestamp | null =>
  date
    ? {
        seconds: String(Math.floor(date.getTime() / 1000)),
        nanos: (date.getTime() % 1000) * 1e6,
      }
    : null;

export const fromTimestamp = (
  timestamp: ProtoTimestamp | null | undefined,
): Date | null =>
  timestamp && (Number(timestamp.seconds) || timestamp.nanos)
    ? new Date(Number(timestamp.seconds) * 1000 + Math.floor(timestamp.nanos / 1e6))
    : null;

export const toJsonBytes = (record: unknown): Buffer =>
  Buffer.from(JSON.stringify(record ?? null), 'utf8');
export const fromJsonBytes = <T = unknown>(
  bytes: Buffer | Uint8Array | string | null | undefined,
): T | null => {
  if (bytes == null || (typeof bytes !== 'string' && bytes.length === 0)) return null;
  return JSON.parse(
    typeof bytes === 'string' ? bytes : Buffer.from(bytes).toString('utf8'),
  ) as T;
};
