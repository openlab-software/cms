import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { engagementAccess } from './grpc/access.js';
import { DB, type EngagementDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'engagement-service',
  module: AppModule,
  grpcPackages: ['cms.engagement.v1'],
  access: () => engagementAccess,
  beforeListen: async (app) => {
    const db = app.get<EngagementDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'engagement-service');
    void new OutboxRelay(db.$client, ['engagement'], 'engagement-service').start();
  },
  ready: async (app) => {
    await app.get<EngagementDb>(DB).$client.query('select 1');
  },
});
