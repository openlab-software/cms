import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapService, OutboxRelay, runMigrations } from '@cms/service-kit';
import { AppModule } from './app.module.js';
import { PluginRegistry } from './application/registry.js';
import { RuntimeService } from './application/runtime.service.js';
import { pluginAccess } from './grpc/access.js';
import { DB, type PluginDb } from './infrastructure/db.js';

const here = dirname(fileURLToPath(import.meta.url));

await bootstrapService({
  name: 'plugin-service',
  module: AppModule,
  grpcPackages: ['cms.plugin.v1'],
  access: (app) => pluginAccess(app.get<PluginDb>(DB)),
  beforeListen: async (app) => {
    const db = app.get<PluginDb>(DB);
    await runMigrations(db, join(here, '../drizzle'), 'plugin-service');
    const registry = app.get(PluginRegistry);
    await registry.scan();
    // registro remoto: sincroniza no boot (em segundo plano) e depois sob demanda pelo
    // admin
    if (registry.registryUrl())
      void registry
        .syncRemote()
        .then((result) =>
          result.errors.forEach((error) => console.warn(`[registro] ${error}`)),
        );
    void app.get(RuntimeService).startEventConsumer();
    void new OutboxRelay(db.$client, ['plugin'], 'plugin-service').start();
  },
  ready: async (app) => {
    await app.get<PluginDb>(DB).$client.query('select 1');
  },
});
