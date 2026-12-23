/**
 * plugin-service — loja, instalação e ciclo de vida de plugins (schema `plugin`).
 * O plugin-service orquestra: lê o manifesto, valida compatibilidade e permissões, e
 * aplica as contribuições chamando os serviços donos (catalog, content, integration) por
 * gRPC. Cada
 * recurso criado fica registrado em `installation_resource` para atualizar ou desinstalar
 * com
 * segurança.
 */
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { audit, messagingTables, primaryKeyColumn, tstz } from '@cms/db-kit';

export const plugin = pgSchema('plugin');

/** Pacotes disponíveis na loja (hoje: os que vêm no build; depois: registro remoto). */
export const pluginPackage = plugin.table(
  'plugin_package',
  {
    id: text('id').notNull(), // 'cms.courses'
    version: text('version').notNull(), // semver
    pluginApiVersion: integer('plugin_api_version').notNull(),
    coreCompat: text('core_compat').notNull(), // faixa semver do core, ex.: '^1.0.0'
    name: text('name').notNull(),
    summary: text('summary').notNull(),
    category: text('category').notNull(), // 'DATA', 'COMMERCE', 'MARKETING', 'CONTENT'...
    publisher: text('publisher').notNull(),
    iconUrl: text('icon_url'),
    manifest: jsonb('manifest').notNull(),
    source: text('source', { enum: ['BUNDLED', 'REGISTRY'] })
      .notNull()
      .default('BUNDLED'),
    checksum: text('checksum').notNull(),
    registeredAt: tstz('registered_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.id, table.version] })],
);

/**
 * Arquivos de pacotes vindos do registro remoto (schemas, mapeamentos, templates),
 * verificados por sha256.
 */
export const pluginPackageFile = plugin.table(
  'plugin_package_file',
  {
    pluginId: text('plugin_id').notNull(),
    version: text('version').notNull(),
    path: text('path').notNull(),
    content: text('content').notNull(),
    sha256: text('sha256').notNull(),
  },
  (table) => [primaryKey({ columns: [table.pluginId, table.version, table.path] })],
);

/** Instalação de um plugin num site. */
export const installation = plugin.table(
  'installation',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    pluginId: text('plugin_id').notNull(),
    version: text('version').notNull(),
    status: text('status', {
      enum: [
        'INSTALLING',
        'NEEDS_CONFIGURATION',
        'ACTIVE',
        'DISABLED',
        'FAILED',
        'UPGRADING',
        'UNINSTALLING',
      ],
    }).notNull(),
    // validado pelo settingsSchema do manifesto
    settings: jsonb('settings').notNull().default({}),
    secretRefs: jsonb('secret_refs').notNull().default({}),
    grantedPermissions: text('granted_permissions')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    lastError: text('last_error'),
    /**
     * host:porta do backend do plugin (PluginRuntimeService), quando o manifesto declara
     * backend.
     */
    backendUrl: text('backend_url'),
    installedAt: tstz('installed_at').notNull().defaultNow(),
    ...audit(),
  },
  (table) => [unique('installation_site_plugin_uq').on(table.siteId, table.pluginId)],
);

/** Tudo que a instalação criou nos outros serviços (para upgrade e desinstalação). */
export const installationResource = plugin.table(
  'installation_resource',
  {
    installationId: uuid('installation_id')
      .notNull()
      .references(() => installation.id, { onDelete: 'cascade' }),
    // chave estável no manifesto, ex.: 'collection:courses'
    contributionKey: text('contribution_key').notNull(),
    ownerService: text('owner_service').notNull(), // 'catalog-service'
    // 'COLLECTION', 'CONNECTION', 'DATA_SOURCE', 'BLOCK_TYPE', 'PAGE_TEMPLATE'
    resourceKind: text('resource_kind').notNull(),
    resourceId: text('resource_id').notNull(),
    // detecta mudança entre versões do plugin
    contributionHash: text('contribution_hash').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.contributionKey] })],
);

/**
 * Passos do ciclo de vida (instalar, atualizar, desinstalar), para acompanhamento e
 * compensação.
 */
export const lifecycleStep = plugin.table(
  'lifecycle_step',
  {
    id: primaryKeyColumn(),
    installationId: uuid('installation_id')
      .notNull()
      .references(() => installation.id, { onDelete: 'cascade' }),
    operation: text('operation', {
      enum: ['INSTALL', 'CONFIGURE', 'ENABLE', 'DISABLE', 'UPGRADE', 'UNINSTALL'],
    }).notNull(),
    contributionKey: text('contribution_key'),
    status: text('status', {
      enum: ['PENDING', 'DONE', 'FAILED', 'COMPENSATED'],
    }).notNull(),
    detail: text('detail'),
    startedAt: tstz('started_at').notNull().defaultNow(),
    finishedAt: tstz('finished_at'),
  },
  (table) => [
    index('lifecycle_step_installation_ix').on(table.installationId, table.startedAt),
  ],
);

export const { outboxEvent, processedEvent } = messagingTables(plugin);
