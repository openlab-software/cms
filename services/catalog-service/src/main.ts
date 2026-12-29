import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { catalogAccess } from './grpc/access.js';
import { DB, type CatalogDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'catalog-service',
  module: AppModule,
  grpcPackages: ['cms.catalog.v1'],
  access: (app) => catalogAccess(app.get<CatalogDb>(DB)),
  beforeListen: async (app) => {
    const db = app.get<CatalogDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'catalog-service');
    const relay = new OutboxRelay(db.$client, ['catalog'], 'catalog-service');
    void relay.start();
  },
  ready: async (app) => {
    await app.get<CatalogDb>(DB).$client.query('select 1');
  },
});
