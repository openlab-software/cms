/**
 * content-service — schemas `core` (site, idiomas, auditoria) e `content`.
 * Campos *_by guardam o id da pessoa (ou o nome digitado antes de existir login).
 * Tradução: árvore de blocos única por versão + traduções por bloco (block_translation).
 * Versionamento: padrão único (@cms/db-kit) para PAGE, TEMPLATE, FRAGMENT, MENU, THEME e
 * FORM.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  CONTENT_KINDS,
  audit,
  headColumns,
  messagingTables,
  oneOf,
  primaryKeyColumn,
  rowVersion,
  softDelete,
  tstz,
  versionColumns,
  versionConstraints,
} from '@cms/db-kit';

/* =====================================================================
 * core
 * ===================================================================== */
export const core = pgSchema('core');

export const site = core.table(
  'site',
  {
    id: primaryKeyColumn(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    defaultLocale: text('default_locale').notNull(),
    timezone: text('timezone').notNull().default('America/Sao_Paulo'),
    status: text('status', { enum: ['ACTIVE', 'MAINTENANCE', 'ARCHIVED'] })
      .notNull()
      .default('ACTIVE'),
    settings: jsonb('settings').notNull().default({}),
    ...audit(),
    ...rowVersion(),
  },
  (table) => [
    oneOf('site_status_ck', table.status, ['ACTIVE', 'MAINTENANCE', 'ARCHIVED']),
  ],
);

export const siteDomain = core.table('site_domain', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id')
    .notNull()
    .references(() => site.id),
  hostname: text('hostname').notNull().unique(),
  isPrimary: boolean('is_primary').notNull().default(false),
  forceHttps: boolean('force_https').notNull().default(true),
});

export const locale = core.table('locale', {
  code: text('code').primaryKey(), // 'pt-BR'
  name: text('name').notNull(),
});

export const siteLocale = core.table(
  'site_locale',
  {
    siteId: uuid('site_id')
      .notNull()
      .references(() => site.id),
    locale: text('locale')
      .notNull()
      .references(() => locale.code),
    urlPrefix: text('url_prefix'), // null = sem prefixo
    isEnabled: boolean('is_enabled').notNull().default(true),
    /**
     * O que fazer quando um texto não foi traduzido: mostrar o idioma padrão ou não
     * publicar a página nesse idioma.
     */
    missingTranslationPolicy: text('missing_translation_policy', {
      enum: ['FALLBACK_DEFAULT', 'HIDE'],
    })
      .notNull()
      .default('FALLBACK_DEFAULT'),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.locale] })],
);

export const auditLog = core.table(
  'audit_log',
  {
    id: primaryKeyColumn(),
    occurredAt: tstz('occurred_at').notNull().defaultNow(),
    actor: text('actor'),
    siteId: uuid('site_id'),
    service: text('service').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    diff: jsonb('diff'),
  },
  (table) => [
    index('audit_log_entity_ix').on(table.entityType, table.entityId, table.occurredAt),
  ],
);

/* =====================================================================
 * content
 * ===================================================================== */
export const content = pgSchema('content');

/* ---------- tipos de bloco e layout ---------- */

export const blockType = content.table('block_type', {
  code: text('code').primaryKey(), // 'CAROUSEL'
  name: text('name').notNull(),
  category: text('category', {
    enum: ['LAYOUT', 'SHOWCASE', 'MEDIA', 'CONTENT', 'DATA', 'FORM', 'NAV'],
  }).notNull(),
  isContainer: boolean('is_container').notNull().default(false),
  /** JSON Schema das props; campos traduzíveis marcados com "x-translatable": true. */
  propsSchema: jsonb('props_schema').notNull(),
  defaultProps: jsonb('default_props').notNull().default({}),
  supportsDataSource: boolean('supports_data_source').notNull().default(false),
  rendererKey: text('renderer_key').notNull(),
  hydrate: text('hydrate', { enum: ['none', 'visible', 'idle', 'load'] })
    .notNull()
    .default('none'),
  schemaVersion: integer('schema_version').notNull().default(1),
  icon: text('icon'),
  isEnabled: boolean('is_enabled').notNull().default(true),
});

export const blockTypeChildRule = content.table(
  'block_type_child_rule',
  {
    parentTypeCode: text('parent_type_code')
      .notNull()
      .references(() => blockType.code),
    childTypeCode: text('child_type_code')
      .notNull()
      .references(() => blockType.code),
    slotKey: text('slot_key').notNull().default('children'),
    maxChildren: integer('max_children'),
  },
  (table) => [
    primaryKey({ columns: [table.parentTypeCode, table.childTypeCode, table.slotKey] }),
  ],
);

export const blockTypeSiteConfig = content.table(
  'block_type_site_config',
  {
    siteId: uuid('site_id').notNull(),
    blockTypeCode: text('block_type_code')
      .notNull()
      .references(() => blockType.code),
    isEnabled: boolean('is_enabled').notNull().default(true),
    label: text('label'),
    helpText: text('help_text'),
    defaultProps: jsonb('default_props'),
    allowedTemplateIds: uuid('allowed_template_ids').array(),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.blockTypeCode] })],
);

export const breakpoint = content.table(
  'breakpoint',
  {
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(), // xs, sm, md, lg, xl
    minWidthPx: integer('min_width_px').notNull(),
    gridColumns: integer('grid_columns').notNull().default(12),
    containerMaxPx: integer('container_max_px'),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.code] })],
);

/* ---------- árvore de blocos (única, compartilhada por todos os idiomas) ---------- */

export const blockTree = content.table('block_tree', {
  id: primaryKeyColumn(),
  ownerKind: text('owner_kind', {
    enum: ['PAGE_VERSION', 'TEMPLATE_VERSION', 'FRAGMENT_VERSION', 'SAVED_BLOCK'],
  }).notNull(),
});

export const block = content.table(
  'block',
  {
    id: primaryKeyColumn(),
    treeId: uuid('tree_id')
      .notNull()
      .references(() => blockTree.id, { onDelete: 'cascade' }),
    parentBlockId: uuid('parent_block_id').references((): AnyPgColumn => block.id, {
      onDelete: 'cascade',
    }),
    slotKey: text('slot_key').notNull().default('children'),
    // índice fracionário; COLLATE "C" aplicado na migração
    sortKey: text('sort_key').notNull(),
    blockTypeCode: text('block_type_code')
      .notNull()
      .references(() => blockType.code),
    name: text('name'),
    /** Props completas no idioma padrão do site (traduzíveis e não traduzíveis). */
    props: jsonb('props').notNull().default({}),
    propsSchemaVersion: integer('props_schema_version').notNull().default(1),
    dataSourceId: uuid('data_source_id'), // catalog.data_source (outro serviço)
    anchorId: text('anchor_id'),
    cssClass: text('css_class'),
    styleOverrides: jsonb('style_overrides'),
    visibilityRule: jsonb('visibility_rule'),
    isLocked: boolean('is_locked').notNull().default(false),
    isHidden: boolean('is_hidden').notNull().default(false),
    originBlockId: uuid('origin_block_id'),
  },
  (table) => [
    index('block_children_ix').on(
      table.treeId,
      table.parentBlockId,
      table.slotKey,
      table.sortKey,
    ),
    uniqueIndex('block_anchor_ux')
      .on(table.treeId, table.anchorId)
      .where(sql.raw('anchor_id is not null')),
  ],
);

/**
 * Só as props marcadas como traduzíveis, por idioma. source_hash detecta tradução
 * desatualizada.
 */
export const blockTranslation = content.table(
  'block_translation',
  {
    blockId: uuid('block_id')
      .notNull()
      .references(() => block.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    props: jsonb('props').notNull(),
    sourceHash: text('source_hash').notNull(),
    translatedAt: tstz('translated_at').notNull().defaultNow(),
    translatedBy: text('translated_by'),
  },
  (table) => [primaryKey({ columns: [table.blockId, table.locale] })],
);

export const blockLayout = content.table(
  'block_layout',
  {
    blockId: uuid('block_id')
      .notNull()
      .references(() => block.id, { onDelete: 'cascade' }),
    breakpointCode: text('breakpoint_code').notNull(),
    colStart: smallint('col_start'),
    colSpan: smallint('col_span'),
    rowStart: smallint('row_start'),
    displayOrder: smallint('display_order'),
    isVisible: boolean('is_visible'),
    alignSelf: text('align_self'),
    justifySelf: text('justify_self'),
    spacing: jsonb('spacing'),
    aspectRatio: text('aspect_ratio'),
    propsOverride: jsonb('props_override'),
  },
  (table) => [primaryKey({ columns: [table.blockId, table.breakpointCode] })],
);

/* ---------- temas (publicável) ---------- */

export const theme = content.table('theme', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  parentThemeId: uuid('parent_theme_id').references((): AnyPgColumn => theme.id),
  ...headColumns(),
  ...audit(),
  ...softDelete(),
  ...rowVersion(),
});

export const themeVersion = content.table(
  'theme_version',
  {
    ...versionColumns(),
    themeId: uuid('theme_id')
      .notNull()
      .references(() => theme.id),
    cssFileKey: text('css_file_key'), // theme-<hash>.css gerado na publicação
  },
  (table) => versionConstraints('theme_version', table, table.themeId),
);

export const themeToken = content.table(
  'theme_token',
  {
    themeVersionId: uuid('theme_version_id')
      .notNull()
      .references(() => themeVersion.id, { onDelete: 'cascade' }),
    tokenKey: text('token_key').notNull(), // 'color.primary'
    tokenGroup: text('token_group', {
      enum: ['COLOR', 'TYPOGRAPHY', 'SPACING', 'RADIUS', 'SHADOW', 'MOTION'],
    }).notNull(),
    mode: text('mode', { enum: ['LIGHT', 'DARK', 'HIGH_CONTRAST'] })
      .notNull()
      .default('LIGHT'),
    value: text('value').notNull(),
    fontAssetId: uuid('font_asset_id'),
  },
  (table) => [
    primaryKey({ columns: [table.themeVersionId, table.tokenKey, table.mode] }),
  ],
);

/* ---------- templates e fragmentos (publicáveis) ---------- */

export const template = content.table(
  'template',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    pageTypes: text('page_types').array(),
    thumbnailAssetId: uuid('thumbnail_asset_id'),
    isActive: boolean('is_active').notNull().default(true),
    ...headColumns(),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('template_code_ux')
      .on(table.siteId, table.code)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const templateVersion = content.table(
  'template_version',
  {
    ...versionColumns(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => template.id),
    blockTreeId: uuid('block_tree_id')
      .notNull()
      .references(() => blockTree.id),
    defaultSeo: jsonb('default_seo'),
  },
  (table) => versionConstraints('template_version', table, table.templateId),
);

export const fragment = content.table(
  'fragment',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(), // 'header', 'footer'
    name: text('name').notNull(),
    placement: jsonb('placement'), // onde aparece: todas, por tipo de página, por prefixo
    ...headColumns(),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('fragment_code_ux')
      .on(table.siteId, table.code)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const fragmentVersion = content.table(
  'fragment_version',
  {
    ...versionColumns(),
    fragmentId: uuid('fragment_id')
      .notNull()
      .references(() => fragment.id),
    blockTreeId: uuid('block_tree_id')
      .notNull()
      .references(() => blockTree.id),
  },
  (table) => versionConstraints('fragment_version', table, table.fragmentId),
);

/* ---------- páginas (publicável) ---------- */

export const page = content.table('page', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  parentPageId: uuid('parent_page_id').references((): AnyPgColumn => page.id),
  // HOME, INSTITUTIONAL, COURSE_DETAIL, LANDING, ERROR_404...
  pageType: text('page_type').notNull(),
  templateId: uuid('template_id').references(() => template.id),
  templateFollowMode: text('template_follow_mode', { enum: ['LATEST', 'PINNED'] })
    .notNull()
    .default('LATEST'),
  themeId: uuid('theme_id').references(() => theme.id),
  isActive: boolean('is_active').notNull().default(true),
  inactiveBehavior: text('inactive_behavior', { enum: ['NOT_FOUND', 'GONE', 'REDIRECT'] })
    .notNull()
    .default('NOT_FOUND'),
  inactiveRedirectPageId: uuid('inactive_redirect_page_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  ...headColumns(),
  ...audit(),
  ...softDelete(),
  ...rowVersion(),
});

/**
 * URL por idioma. is_pattern permite rotas com parâmetro, ex.: /cursos/:slug (detalhe de
 * curso).
 */
export const pageLocale = content.table(
  'page_locale',
  {
    id: primaryKeyColumn(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => page.id),
    siteId: uuid('site_id').notNull(),
    locale: text('locale').notNull(),
    slug: text('slug').notNull(),
    fullPath: text('full_path').notNull(),
    isPattern: boolean('is_pattern').notNull().default(false),
    isEnabled: boolean('is_enabled').notNull().default(true),
    ...softDelete(),
  },
  (table) => [
    unique('page_locale_page_uq').on(table.pageId, table.locale),
    uniqueIndex('page_locale_path_ux')
      .on(table.siteId, table.locale, table.fullPath)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const pageVersion = content.table(
  'page_version',
  {
    ...versionColumns(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => page.id),
    blockTreeId: uuid('block_tree_id')
      .notNull()
      .references(() => blockTree.id),
    templateVersionId: uuid('template_version_id').references(() => templateVersion.id),
  },
  (table) => versionConstraints('page_version', table, table.pageId),
);

/** Campos da versão que variam por idioma: título, SEO e situação da tradução. */
export const pageVersionLocale = content.table(
  'page_version_locale',
  {
    pageVersionId: uuid('page_version_id')
      .notNull()
      .references(() => pageVersion.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    metaTitle: text('meta_title'),
    metaDescription: text('meta_description'),
    canonicalUrl: text('canonical_url'),
    robotsIndex: boolean('robots_index').notNull().default(true),
    robotsFollow: boolean('robots_follow').notNull().default(true),
    ogTitle: text('og_title'),
    ogDescription: text('og_description'),
    ogImageAssetId: uuid('og_image_asset_id'),
    structuredData: jsonb('structured_data'),
    sitemapInclude: boolean('sitemap_include').notNull().default(true),
    sitemapPriority: numeric('sitemap_priority', { precision: 2, scale: 1 }),
    translationStatus: text('translation_status', {
      enum: ['COMPLETE', 'PARTIAL', 'OUTDATED', 'MISSING'],
    })
      .notNull()
      .default('MISSING'),
  },
  (table) => [primaryKey({ columns: [table.pageVersionId, table.locale] })],
);

export const pageMetaTag = content.table('page_meta_tag', {
  id: primaryKeyColumn(),
  pageVersionId: uuid('page_version_id')
    .notNull()
    .references(() => pageVersion.id, { onDelete: 'cascade' }),
  locale: text('locale'), // null = todos os idiomas
  tagKind: text('tag_kind', {
    enum: ['META_NAME', 'META_PROPERTY', 'LINK', 'SCRIPT_JSONLD'],
  }).notNull(),
  tagKey: text('tag_key').notNull(),
  tagValue: text('tag_value').notNull(),
});

export const pagePathHistory = content.table('page_path_history', {
  id: primaryKeyColumn(),
  pageLocaleId: uuid('page_locale_id')
    .notNull()
    .references(() => pageLocale.id),
  oldPath: text('old_path').notNull(),
  newPath: text('new_path').notNull(),
  changedAt: tstz('changed_at').notNull().defaultNow(),
  redirectId: uuid('redirect_id'),
});

/* ---------- menus (publicável) ---------- */

export const menu = content.table(
  'menu',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(), // main, footer, mobile
    name: text('name').notNull(),
    ...headColumns(),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('menu_code_ux')
      .on(table.siteId, table.code)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const menuVersion = content.table(
  'menu_version',
  {
    ...versionColumns(),
    menuId: uuid('menu_id')
      .notNull()
      .references(() => menu.id),
  },
  (table) => versionConstraints('menu_version', table, table.menuId),
);

export const menuItem = content.table('menu_item', {
  id: primaryKeyColumn(),
  menuVersionId: uuid('menu_version_id')
    .notNull()
    .references(() => menuVersion.id, { onDelete: 'cascade' }),
  parentItemId: uuid('parent_item_id').references((): AnyPgColumn => menuItem.id, {
    onDelete: 'cascade',
  }),
  sortKey: text('sort_key').notNull(),
  label: text('label').notNull(), // idioma padrão
  link: jsonb('link').notNull(),
  iconAssetId: uuid('icon_asset_id'),
  description: text('description'),
  isHighlighted: boolean('is_highlighted').notNull().default(false),
  visibilityRule: jsonb('visibility_rule'),
  isActive: boolean('is_active').notNull().default(true),
});

export const menuItemTranslation = content.table(
  'menu_item_translation',
  {
    menuItemId: uuid('menu_item_id')
      .notNull()
      .references(() => menuItem.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    label: text('label').notNull(),
    description: text('description'),
    sourceHash: text('source_hash').notNull(),
  },
  (table) => [primaryKey({ columns: [table.menuItemId, table.locale] })],
);

/*
 * ---------- formulários (publicável; submissões ficam no engagement-service) ----------
 */

export const form = content.table(
  'form',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    ...headColumns(),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('form_code_ux')
      .on(table.siteId, table.code)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const formVersion = content.table(
  'form_version',
  {
    ...versionColumns(),
    formId: uuid('form_id')
      .notNull()
      .references(() => form.id),
    // campos, validação, lógica condicional
    fieldsSchema: jsonb('fields_schema').notNull(),
    successAction: jsonb('success_action').notNull(),
    notifyEmails: text('notify_emails').array(),
    retentionDays: integer('retention_days').notNull().default(365),
    captchaRequired: boolean('captcha_required').notNull().default(true),
  },
  (table) => versionConstraints('form_version', table, table.formId),
);

export const formVersionTranslation = content.table(
  'form_version_translation',
  {
    formVersionId: uuid('form_version_id')
      .notNull()
      .references(() => formVersion.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    strings: jsonb('strings').notNull(), // rótulos, ajudas, mensagens
    sourceHash: text('source_hash').notNull(),
  },
  (table) => [primaryKey({ columns: [table.formVersionId, table.locale] })],
);

/* ---------- peças genéricas do padrão de versionamento ---------- */

/** Resultado da publicação por versão e idioma: JSON resolvido + CSS de layout gerado. */
export const versionSnapshot = content.table(
  'version_snapshot',
  {
    contentKind: text('content_kind', { enum: CONTENT_KINDS }).notNull(),
    versionId: uuid('version_id').notNull(),
    locale: text('locale').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    snapshotHash: text('snapshot_hash').notNull(),
    layoutCss: text('layout_css'),
    layoutCssHash: text('layout_css_hash'), // sha256 para a CSP
    builtAt: tstz('built_at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.contentKind, table.versionId, table.locale] }),
  ],
);

export const workflow = content.table('workflow', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  contentKind: text('content_kind', { enum: CONTENT_KINDS }).notNull(),
  pageType: text('page_type'),
  pathPrefix: text('path_prefix'),
  priority: integer('priority').notNull().default(100),
  allowSelfApproval: boolean('allow_self_approval').notNull().default(true),
  reviewDeadlineDays: integer('review_deadline_days'),
  blockingChecks: text('blocking_checks')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  ...audit(),
});

export const workflowStep = content.table(
  'workflow_step',
  {
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => workflow.id, { onDelete: 'cascade' }),
    stepOrder: smallint('step_order').notNull(),
    name: text('name').notNull(),
    // ids de pessoas (ou nomes, de antes de existir login)
    approvers: text('approvers').array(),
    requiredApprovals: smallint('required_approvals').notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.workflowId, table.stepOrder] })],
);

export const approval = content.table(
  'approval',
  {
    id: primaryKeyColumn(),
    contentKind: text('content_kind', { enum: CONTENT_KINDS }).notNull(),
    versionId: uuid('version_id').notNull(),
    workflowId: uuid('workflow_id').references(() => workflow.id),
    stepOrder: smallint('step_order'),
    reviewer: text('reviewer').notNull(),
    decision: text('decision', { enum: ['APPROVED', 'CHANGES_REQUESTED'] }).notNull(),
    comment: text('comment'),
    decidedAt: tstz('decided_at').notNull().defaultNow(),
  },
  (table) => [index('approval_version_ix').on(table.contentKind, table.versionId)],
);

export const reviewComment = content.table('review_comment', {
  id: primaryKeyColumn(),
  contentKind: text('content_kind', { enum: CONTENT_KINDS }).notNull(),
  versionId: uuid('version_id').notNull(),
  blockId: uuid('block_id'),
  parentId: uuid('parent_id').references((): AnyPgColumn => reviewComment.id),
  author: text('author').notNull(),
  body: text('body').notNull(),
  resolvedAt: tstz('resolved_at'),
  resolvedBy: text('resolved_by'),
  createdAt: tstz('created_at').notNull().defaultNow(),
});

/** Agenda única para publicar/despublicar qualquer tipo de conteúdo. */
export const scheduledAction = content.table(
  'scheduled_action',
  {
    id: primaryKeyColumn(),
    contentKind: text('content_kind', { enum: CONTENT_KINDS }).notNull(),
    versionId: uuid('version_id').notNull(),
    action: text('action', { enum: ['PUBLISH', 'UNPUBLISH'] }).notNull(),
    runAt: tstz('run_at').notNull(),
    status: text('status', { enum: ['PENDING', 'DONE', 'CANCELLED', 'FAILED'] })
      .notNull()
      .default('PENDING'),
    lastError: text('last_error'),
    ...audit(),
  },
  (table) => [
    index('scheduled_action_due_ix').on(table.runAt).where(sql.raw(`status = 'PENDING'`)),
  ],
);

/* ---------- SEO, URLs, referências ---------- */

export const redirect = content.table(
  'redirect',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    sourceHost: text('source_host'),
    sourcePath: text('source_path').notNull(),
    matchType: text('match_type', { enum: ['EXACT', 'PREFIX', 'REGEX'] }).notNull(),
    caseSensitive: boolean('case_sensitive').notNull().default(false),
    targetKind: text('target_kind', { enum: ['URL', 'PAGE', 'GONE'] }).notNull(),
    targetUrl: text('target_url'),
    targetPageId: uuid('target_page_id'),
    targetLocale: text('target_locale'),
    statusCode: smallint('status_code').notNull(),
    preserveQuery: boolean('preserve_query').notNull().default(true),
    priority: integer('priority').notNull().default(100),
    startsAt: tstz('starts_at'),
    endsAt: tstz('ends_at'),
    origin: text('origin', { enum: ['MANUAL', 'AUTO_SLUG_CHANGE', 'IMPORT'] }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    note: text('note'),
    hitCount: integer('hit_count').notNull().default(0),
    lastHitAt: tstz('last_hit_at'),
    ...audit(),
    ...softDelete(),
  },
  (table) => [
    uniqueIndex('redirect_exact_ux')
      .on(table.siteId, sql`lower(${table.sourcePath})`)
      .where(sql.raw(`match_type = 'EXACT' and deleted_at is null`)),
    oneOf('redirect_status_code_ck', table.statusCode, [
      '301',
      '302',
      '307',
      '308',
      '410',
    ]),
  ],
);

export const contentReference = content.table(
  'content_reference',
  {
    sourceBlockId: uuid('source_block_id').notNull(),
    sourceTreeId: uuid('source_tree_id').notNull(),
    fieldPath: text('field_path').notNull(),
    refKind: text('ref_kind', {
      enum: ['PAGE', 'ASSET', 'FRAGMENT', 'FORM', 'DATA_SOURCE', 'ANCHOR'],
    }).notNull(),
    refId: text('ref_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sourceBlockId, table.fieldPath] }),
    index('content_reference_target_ix').on(table.refKind, table.refId),
  ],
);

export const siteSeoSettings = content.table('site_seo_settings', {
  siteId: uuid('site_id').primaryKey(),
  titleTemplate: jsonb('title_template').notNull(), // por idioma
  defaultOgImageAssetId: uuid('default_og_image_asset_id'),
  robotsTxt: text('robots_txt').notNull(),
  organizationJsonld: jsonb('organization_jsonld'),
});

export const siteUrlPolicy = content.table('site_url_policy', {
  siteId: uuid('site_id').primaryKey(),
  trailingSlash: text('trailing_slash', { enum: ['ALWAYS', 'NEVER'] })
    .notNull()
    .default('NEVER'),
  forceLowercase: boolean('force_lowercase').notNull().default(true),
  reservedPaths: text('reserved_paths')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  trashRetentionDays: integer('trash_retention_days').notNull().default(30),
});

export const savedBlock = content.table('saved_block', {
  id: primaryKeyColumn(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
  category: text('category'),
  blockTreeId: uuid('block_tree_id')
    .notNull()
    .references(() => blockTree.id),
  thumbnailAssetId: uuid('thumbnail_asset_id'),
  ...audit(),
});

export const { outboxEvent, processedEvent } = messagingTables(content);
