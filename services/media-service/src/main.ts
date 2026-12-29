import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { MediaService } from './application/media.service.js';
import { mediaAccess } from './grpc/access.js';
import { DB, type MediaDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'media-service',
  module: AppModule,
  grpcPackages: ['cms.media.v1'],
  access: (app) => mediaAccess(app.get<MediaDb>(DB)),
  beforeListen: async (app) => {
    const db = app.get<MediaDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'media-service');
    // em segundo plano: o storage pode subir depois
    void app.get(MediaService).ensureBucket();
    void new OutboxRelay(db.$client, ['media'], 'media-service').start();
  },
  ready: async (app) => {
    await app.get<MediaDb>(DB).$client.query('select 1');
  },
});
