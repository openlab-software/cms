import 'reflect-metadata';
import { Logger, type INestApplication, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { envInt } from './env.js';
import { grpcServerOptions } from './grpc.js';

export interface BootstrapOptions {
  name: string;
  module: Type<unknown>;
  /** Pacotes gRPC servidos (ex.: ['cms.content.v1']). Vazio = sem servidor gRPC (o BFF). */
  grpcPackages?: string[];
  /** Executado antes de abrir as portas (migrações, seed, registro de plugins). */
  beforeListen?: (app: INestApplication) => Promise<void>;
  /** Readiness: verifica dependências (ex.: select 1 no banco). */
  ready?: (app: INestApplication) => Promise<void>;
  cors?: boolean;
}

/** Sobe um serviço NestJS (Fastify) com /health, /ready e, se houver, o servidor gRPC. */
export async function bootstrapService(o: BootstrapOptions) {
  const log = new Logger(o.name);
  const app = await NestFactory.create<NestFastifyApplication>(o.module, new FastifyAdapter({ bodyLimit: 10 * 1024 * 1024 }), {
    bufferLogs: false,
  });
  if (o.cors) app.enableCors({ origin: true, credentials: false });
  const fastify = app.getHttpAdapter().getInstance();
  fastify.get('/health', async () => ({ status: 'ok', service: o.name }));
  fastify.get('/ready', async (_req, reply) => {
    try {
      await o.ready?.(app);
      return { status: 'ready', service: o.name };
    } catch (e) {
      return reply.code(503).send({ status: 'not-ready', error: (e as Error).message });
    }
  });
  app.enableShutdownHooks();

  if (o.beforeListen) await o.beforeListen(app);

  if (o.grpcPackages?.length) {
    const port = envInt('GRPC_PORT', 50051);
    app.connectMicroservice<MicroserviceOptions>({ transport: Transport.GRPC, options: grpcServerOptions(o.grpcPackages, port) });
    await app.startAllMicroservices();
    log.log(`gRPC ouvindo em :${port} (${o.grpcPackages.join(', ')})`);
  }
  const httpPort = envInt('HTTP_PORT', 3000);
  await app.listen({ port: httpPort, host: '0.0.0.0' });
  log.log(`HTTP ouvindo em :${httpPort}`);
  return app;
}
