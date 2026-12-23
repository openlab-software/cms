/** media-service — catálogo de arquivos (schema `media`). */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  numeric,
  pgSchema,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  audit,
  messagingTables,
  primaryKeyColumn,
  rowVersion,
  softDelete,
  tstz,
} from '@cms/db-kit';

export const media = pgSchema('media');

export const folder = media.table(
  'folder',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    parentId: uuid('parent_id'),
    name: text('name').notNull(),
    path: text('path').notNull(),
  },
  (table) => [unique('folder_path_uq').on(table.siteId, table.path)],
);

export const asset = media.table(
  'asset',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    folderId: uuid('folder_id').references(() => folder.id),
    kind: text('kind', {
      enum: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'FONT', 'OTHER'],
    }).notNull(),
    originalFilename: text('original_filename').notNull(),
    publicSlug: text('public_slug').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    checksumSha256: text('checksum_sha256').notNull(),
    storageKey: text('storage_key').notNull(),
    width: integer('width'),
    height: integer('height'),
    durationMs: integer('duration_ms'),
    focalX: numeric('focal_x', { precision: 4, scale: 3 }),
    focalY: numeric('focal_y', { precision: 4, scale: 3 }),
    title: text('title'),
    defaultAlt: text('default_alt'),
    caption: text('caption'),
    credits: text('credits'),
    license: text('license'),
    licenseExpiresAt: tstz('license_expires_at'),
    status: text('status', { enum: ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] })
      .notNull()
      .default('UPLOADING'),
    isDownloadable: boolean('is_downloadable').notNull().default(true),
    ...audit(),
    ...softDelete(),
    ...rowVersion(),
  },
  (table) => [
    uniqueIndex('asset_checksum_ux')
      .on(table.siteId, table.checksumSha256)
      .where(sql.raw('deleted_at is null')),
  ],
);

export const assetVariant = media.table(
  'asset_variant',
  {
    id: primaryKeyColumn(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => asset.id, { onDelete: 'cascade' }),
    code: text('code').notNull(), // 'w640-webp'
    format: text('format').notNull(),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    storageKey: text('storage_key').notNull(),
  },
  (table) => [unique('asset_variant_code_uq').on(table.assetId, table.code)],
);

export const assetLocalization = media.table(
  'asset_localization',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => asset.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    altText: text('alt_text'),
    caption: text('caption'),
    title: text('title'),
  },
  (table) => [primaryKey({ columns: [table.assetId, table.locale] })],
);

export const tag = media.table(
  'tag',
  {
    id: primaryKeyColumn(),
    siteId: uuid('site_id').notNull(),
    name: text('name').notNull(),
  },
  (table) => [unique('tag_name_uq').on(table.siteId, table.name)],
);

export const assetTag = media.table(
  'asset_tag',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => asset.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.assetId, table.tagId] })],
);

export const assetUsage = media.table(
  'asset_usage',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => asset.id),
    ownerService: text('owner_service').notNull(),
    ownerType: text('owner_type').notNull(),
    ownerId: uuid('owner_id').notNull(),
    fieldPath: text('field_path').notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.assetId, table.ownerType, table.ownerId, table.fieldPath],
    }),
  ],
);

export const { outboxEvent, processedEvent } = messagingTables(media);
