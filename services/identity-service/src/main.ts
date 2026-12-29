import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { SetupService } from './application/setup.service.js';
import { identityAccess } from './grpc/access.js';
import { DB, type IdentityDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'identity-service',
  module: AppModule,
  grpcPackages: ['cms.identity.v1'],
  access: () => identityAccess,
  beforeListen: async (app) => {
    await runMigrations(
      app.get<IdentityDb>(DB),
      join(here, '../drizzle'),
      'identity-service',
    );
    // em segundo plano: o Keycloak e o content-service podem subir depois
    void app.get(SetupService).run();
  },
  ready: async (app) => {
    await app.get<IdentityDb>(DB).$client.query('select 1');
  },
});
