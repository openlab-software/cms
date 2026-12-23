import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { RpcException } from '@nestjs/microservices';
import { env } from './env.js';

export { status as GrpcStatus } from '@grpc/grpc-js';

/** Opções únicas do proto-loader para servidores e clientes (camelCase, enums como texto). */
export const LOADER_OPTIONS: protoLoader.Options = {
  keepCase: false, longs: String, enums: String, defaults: true, oneofs: true,
};

export function protoRoot(): string {
  if (process.env.PROTO_ROOT) return process.env.PROTO_ROOT;
  const req = createRequire(import.meta.url);
  return join(dirname(req.resolve('@cms/contracts/package.json')), 'proto');
}

/** Todos os .proto do contrato, relativos à raiz (para que os imports "cms/common/v1/..." resolvam). */
export function protoFiles(filter?: (rel: string) => boolean): string[] {
  const root = protoRoot();
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.proto')) out.push(relative(root, p));
    }
  };
  walk(join(root, 'cms'));
  return filter ? out.filter(filter) : out;
}

/** Opções do servidor gRPC do Nest para os pacotes informados (ex.: ['cms.content.v1']). */
export function grpcServerOptions(packages: string[], port: number) {
  const files = protoFiles((rel) => packages.some((p) => rel.startsWith(p.replace(/^cms\./, 'cms/').replace(/\./g, '/'))));
  return {
    package: packages,
    protoPath: files,
    url: `0.0.0.0:${port}`,
    loader: { ...LOADER_OPTIONS, includeDirs: [protoRoot()] },
  };
}

let packageDefinition: grpc.GrpcObject | undefined;
function loadAll(): grpc.GrpcObject {
  if (!packageDefinition) {
    const def = protoLoader.loadSync(protoFiles(), { ...LOADER_OPTIONS, includeDirs: [protoRoot()] });
    packageDefinition = grpc.loadPackageDefinition(def);
  }
  return packageDefinition;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GrpcClient = Record<string, (req: any, opts?: { deadlineMs?: number; metadata?: Record<string, string> }) => Promise<any>>;

const clientCache = new Map<string, GrpcClient>();

/**
 * Cliente gRPC com métodos em Promise. `fqService` = 'cms.content.v1.PageService'.
 * `urlEnv` é o nome da variável com host:porta (ex.: CONTENT_GRPC_URL).
 */
export function grpcClient(fqService: string, urlEnv: string, fallbackUrl?: string): GrpcClient {
  return grpcClientAt(fqService, env(urlEnv, fallbackUrl));
}

/** Cliente para um endereço conhecido só em tempo de execução (ex.: backend de um plugin instalado). */
export function grpcClientAt(fqService: string, url: string): GrpcClient {
  const key = `${fqService}@${url}`;
  const cached = clientCache.get(key);
  if (cached) return cached;
  const parts = fqService.split('.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let ctor: any = loadAll();
  for (const p of parts) ctor = ctor?.[p];
  if (typeof ctor !== 'function') throw new Error(`Serviço gRPC não encontrado nos contratos: ${fqService}`);
  const raw = new ctor(url, grpc.credentials.createInsecure(), {
    'grpc.keepalive_time_ms': 30_000,
    'grpc.max_receive_message_length': 32 * 1024 * 1024,
  });
  const client: GrpcClient = new Proxy({} as GrpcClient, {
    get(_t, method: string) {
      if (typeof raw[method] !== 'function') return undefined;
      return (req: unknown, opts?: { deadlineMs?: number; metadata?: Record<string, string> }) =>
        new Promise((resolve, reject) => {
          const md = new grpc.Metadata();
          for (const [k, v] of Object.entries(opts?.metadata ?? {})) md.set(k, v);
          raw[method](req ?? {}, md, { deadline: Date.now() + (opts?.deadlineMs ?? 8000) },
            (err: grpc.ServiceError | null, res: unknown) => (err ? reject(err) : resolve(res)));
        });
    },
  });
  clientCache.set(key, client);
  return client;
}

/** Erro de domínio traduzido para status gRPC. */
export const rpcError = (code: grpc.status, message: string, details?: Record<string, unknown>) =>
  new RpcException({ code, message: details ? `${message} ${JSON.stringify(details)}` : message });
export const notFound = (what: string) => rpcError(grpc.status.NOT_FOUND, `${what} não encontrado(a)`);
export const invalid = (message: string) => rpcError(grpc.status.INVALID_ARGUMENT, message);
export const conflict = (message: string) => rpcError(grpc.status.ABORTED, message);
export const precondition = (message: string) => rpcError(grpc.status.FAILED_PRECONDITION, message);

export const isGrpcError = (e: unknown): e is grpc.ServiceError =>
  typeof e === 'object' && e !== null && 'code' in e && 'details' in e;
