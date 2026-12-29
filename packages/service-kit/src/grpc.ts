import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { RpcException } from '@nestjs/microservices';
import { currentCall } from './call-context.js';
import { env } from './env.js';
import { serviceToken } from './tokens.js';

export { status as GrpcStatus } from '@grpc/grpc-js';

/**
 * Opções únicas do proto-loader para servidores e clientes (camelCase, enums como texto).
 */
export const LOADER_OPTIONS: protoLoader.Options = {
  keepCase: false,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
};

export function protoRoot(): string {
  if (process.env.PROTO_ROOT) return process.env.PROTO_ROOT;
  const requireModule = createRequire(import.meta.url);
  return join(dirname(requireModule.resolve('@cms/contracts/package.json')), 'proto');
}

/**
 * Todos os .proto do contrato, relativos à raiz (para que os imports "cms/common/v1/..."
 * resolvam).
 */
export function protoFiles(filter?: (relativePath: string) => boolean): string[] {
  const root = protoRoot();
  const out: string[] = [];
  const walk = (directory: string) => {
    for (const name of readdirSync(directory)) {
      const fullPath = join(directory, name);
      if (statSync(fullPath).isDirectory()) walk(fullPath);
      else if (name.endsWith('.proto')) out.push(relative(root, fullPath));
    }
  };
  walk(join(root, 'cms'));
  return filter ? out.filter(filter) : out;
}

/**
 * Opções do servidor gRPC do Nest para os pacotes informados (ex.: ['cms.content.v1']).
 */
export function grpcServerOptions(packages: string[], port: number) {
  const files = protoFiles((relativePath) =>
    packages.some((packageName) =>
      relativePath.startsWith(packageName.replace(/^cms\./, 'cms/').replace(/\./g, '/')),
    ),
  );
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
    const definition = protoLoader.loadSync(protoFiles(), {
      ...LOADER_OPTIONS,
      includeDirs: [protoRoot()],
    });
    packageDefinition = grpc.loadPackageDefinition(definition);
  }
  return packageDefinition;
}

interface CallOptions {
  deadlineMs?: number;
  metadata?: Record<string, string>;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GrpcClient = Record<
  string,
  (request: any, options?: CallOptions) => Promise<any>
>;
type Credentials = () => Promise<Record<string, string>>;

/**
 * Identificação que vai em toda chamada interna: o token deste serviço e, se alguém está
 * logado, o token da pessoa e o site em que ela age.
 */
const internalCredentials: Credentials = async () => {
  const { userToken, userTokenExpiresAt = 0, siteId } = currentCall();
  let token: string;
  try {
    token = await serviceToken();
  } catch (error) {
    throw Object.assign(error as Error, {
      code: grpc.status.UNAVAILABLE,
      details: `Sem token de serviço: ${(error as Error).message}`,
    });
  }
  // numa operação longa o token da pessoa pode vencer: o serviço segue com o próprio
  const isUserTokenValid = userToken && userTokenExpiresAt * 1000 > Date.now();
  return {
    authorization: `Bearer ${token}`,
    ...(isUserTokenValid ? { 'x-user-token': `Bearer ${userToken}` } : {}),
    ...(siteId ? { 'x-site-id': siteId } : {}),
  };
};

const clientCache = new Map<string, GrpcClient>();

/**
 * Cliente gRPC de um serviço interno, com métodos em Promise e já identificado.
 * `fqService` = 'cms.content.v1.PageService'. `urlEnv` é o nome da variável com
 * host:porta (ex.: CONTENT_GRPC_URL).
 */
export function grpcClient(
  fqService: string,
  urlEnv: string,
  fallbackUrl?: string,
): GrpcClient {
  return clientFor(fqService, env(urlEnv, fallbackUrl), internalCredentials);
}

/**
 * Cliente para um endereço de fora do CMS, conhecido só em tempo de execução (o
 * backend de um plugin instalado). Nenhum token do CMS vai junto.
 */
export function grpcClientAt(fqService: string, url: string): GrpcClient {
  return clientFor(fqService, url);
}

function clientFor(fqService: string, url: string, credentials?: Credentials) {
  const key = `${credentials ? 'interno' : 'externo'}:${fqService}@${url}`;
  const cached = clientCache.get(key);
  if (cached) return cached;
  const parts = fqService.split('.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let ServiceClient: any = loadAll();
  for (const part of parts) ServiceClient = ServiceClient?.[part];
  if (typeof ServiceClient !== 'function')
    throw new Error(`Serviço gRPC não encontrado nos contratos: ${fqService}`);
  const raw = new ServiceClient(url, grpc.credentials.createInsecure(), {
    'grpc.keepalive_time_ms': 30_000,
    'grpc.max_receive_message_length': 32 * 1024 * 1024,
  });
  const client: GrpcClient = new Proxy({} as GrpcClient, {
    get(_target, method: string) {
      if (typeof raw[method] !== 'function') return undefined;
      return async (request: unknown, options?: CallOptions) => {
        const metadata = new grpc.Metadata();
        const entries = { ...options?.metadata, ...(await credentials?.()) };
        for (const [key, value] of Object.entries(entries)) metadata.set(key, value);
        return new Promise((resolve, reject) => {
          raw[method](
            request ?? {},
            metadata,
            { deadline: Date.now() + (options?.deadlineMs ?? 8000) },
            (error: grpc.ServiceError | null, response: unknown) =>
              error ? reject(error) : resolve(response),
          );
        });
      };
    },
  });
  clientCache.set(key, client);
  return client;
}

/** Erro de domínio traduzido para status gRPC. */
export const rpcError = (
  code: grpc.status,
  message: string,
  details?: Record<string, unknown>,
) =>
  new RpcException({
    code,
    message: details ? `${message} ${JSON.stringify(details)}` : message,
  });
export const notFound = (what: string) =>
  rpcError(grpc.status.NOT_FOUND, `${what} não encontrado(a)`);
export const invalid = (message: string) =>
  rpcError(grpc.status.INVALID_ARGUMENT, message);
export const conflict = (message: string) => rpcError(grpc.status.ABORTED, message);
export const precondition = (message: string) =>
  rpcError(grpc.status.FAILED_PRECONDITION, message);

export const isGrpcError = (error: unknown): error is grpc.ServiceError =>
  typeof error === 'object' && error !== null && 'code' in error && 'details' in error;
