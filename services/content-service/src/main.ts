import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { FragmentsService } from './application/fragments.service.js';
import { PagesService } from './application/pages.service.js';
import { ThemesService } from './application/themes.service.js';
import { VersionsService } from './application/versions.service.js';
import { contentAccess } from './grpc/access.js';
import { DB, type ContentDb } from './infrastructure/db.js';
import { seed } from './infrastructure/seed.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'content-service',
  module: AppModule,
  grpcPackages: ['cms.content.v1'],
  access: (app) => contentAccess(app.get<ContentDb>(DB)),
  beforeListen: async (app) => {
    const db = app.get<ContentDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'content-service');
    const versions = app.get(VersionsService);
    await seed(
      db,
      app.get(PagesService),
      versions,
      app.get(FragmentsService),
      app.get(ThemesService),
    );
    // agendador de publicações: roda em todas as réplicas; SKIP LOCKED evita execução
    // dupla
    const every = Number(process.env.SCHEDULER_INTERVAL_MS ?? 15_000);
    setInterval(
      () => void versions.runDueSchedules().catch(() => undefined),
      every,
    ).unref();
    const relay = new OutboxRelay(db.$client, ['content'], 'content-service');
    void relay.start();
  },
  ready: async (app) => {
    await app.get<ContentDb>(DB).$client.query('select 1');
  },
});
