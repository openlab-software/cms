/**
 * Conversões entre objetos JS e os tipos bem conhecidos do protobuf, no formato do @grpc/proto-loader
 * (Struct = { fields }, Value = { stringValue | numberValue | ... }, Timestamp = { seconds, nanos }).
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

export function toValue(v: unknown): ProtoValue {
  if (v === null || v === undefined) return { nullValue: 'NULL_VALUE' };
  if (typeof v === 'number') return { numberValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { boolValue: v };
  if (Array.isArray(v)) return { listValue: { values: v.map(toValue) } };
  if (v instanceof Date) return { stringValue: v.toISOString() };
  if (typeof v === 'object') return { structValue: toStruct(v as Record<string, unknown>) };
  return { stringValue: String(v) };
}

export function toStruct(o: Record<string, unknown> | null | undefined): ProtoStruct {
  const fields: Record<string, ProtoValue> = {};
  for (const [k, v] of Object.entries(o ?? {})) if (v !== undefined) fields[k] = toValue(v);
  return { fields };
}

export function fromValue(v: ProtoValue | null | undefined): unknown {
  if (!v) return null;
  const kind = v.kind ?? Object.keys(v).find((k) => k.endsWith('Value') || k === 'listValue');
  switch (kind) {
    case 'numberValue': return v.numberValue;
    case 'stringValue': return v.stringValue;
    case 'boolValue': return v.boolValue;
    case 'structValue': return fromStruct(v.structValue);
    case 'listValue': return (v.listValue?.values ?? []).map(fromValue);
    default: return null;
  }
}

export function fromStruct(s: ProtoStruct | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s?.fields ?? {})) out[k] = fromValue(v);
  return out;
}

export const toTimestamp = (d: Date | null | undefined): ProtoTimestamp | null =>
  d ? { seconds: String(Math.floor(d.getTime() / 1000)), nanos: (d.getTime() % 1000) * 1e6 } : null;

export const fromTimestamp = (t: ProtoTimestamp | null | undefined): Date | null =>
  t && (Number(t.seconds) || t.nanos) ? new Date(Number(t.seconds) * 1000 + Math.floor(t.nanos / 1e6)) : null;

export const toJsonBytes = (o: unknown): Buffer => Buffer.from(JSON.stringify(o ?? null), 'utf8');
export const fromJsonBytes = <T = unknown>(b: Buffer | Uint8Array | string | null | undefined): T | null => {
  if (b == null || (typeof b !== 'string' && b.length === 0)) return null;
  return JSON.parse(typeof b === 'string' ? b : Buffer.from(b).toString('utf8')) as T;
};
