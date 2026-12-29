import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { analyticsAccess } from './grpc/access.js';
import { DB, type AnalyticsDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'analytics-service',
  module: AppModule,
  grpcPackages: ['cms.analytics.v1'],
  access: () => analyticsAccess,
  beforeListen: async (app) => {
    const db = app.get<AnalyticsDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'analytics-service');
    void db;
  },
  ready: async (app) => {
    await app.get<AnalyticsDb>(DB).$client.query('select 1');
  },
});
