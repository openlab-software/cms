import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { IntegrationService } from './application/integration.service.js';
import { integrationAccess } from './grpc/access.js';
import { DB, type IntegrationDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'integration-service',
  module: AppModule,
  grpcPackages: ['cms.integration.v1'],
  access: (app) => integrationAccess(app.get<IntegrationDb>(DB)),
  beforeListen: async (app) => {
    const db = app.get<IntegrationDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'integration-service');
    await app.get(IntegrationService).registerBuiltIns();
    void new OutboxRelay(db.$client, ['integration'], 'integration-service').start();
  },
  ready: async (app) => {
    await app.get<IntegrationDb>(DB).$client.query('select 1');
  },
});
