/** media-service — catálogo de arquivos (schema `media`). */
import { sql } from 'drizzle-orm';
import { bigint, boolean, integer, numeric, pgSchema, primaryKey, text, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { audit, messagingTables, pk, rowVersion, softDelete, tstz } from '@cms/db-kit';

export const media = pgSchema('media');

export const folder = media.table('folder', {
  id: pk(),
  siteId: uuid('site_id').notNull(),
  parentId: uuid('parent_id'),
  name: text('name').notNull(),
  path: text('path').notNull(),
}, (t) => [unique('folder_path_uq').on(t.siteId, t.path)]);

export const asset = media.table('asset', {
  id: pk(),
  siteId: uuid('site_id').notNull(),
  folderId: uuid('folder_id').references(() => folder.id),
  kind: text('kind', { enum: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'FONT', 'OTHER'] }).notNull(),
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
  status: text('status', { enum: ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] }).notNull().default('UPLOADING'),
  isDownloadable: boolean('is_downloadable').notNull().default(true),
  ...audit(),
  ...softDelete(),
  ...rowVersion(),
}, (t) => [uniqueIndex('asset_checksum_ux').on(t.siteId, t.checksumSha256).where(sql.raw('deleted_at is null'))]);

export const assetVariant = media.table('asset_variant', {
  id: pk(),
  assetId: uuid('asset_id').notNull().references(() => asset.id, { onDelete: 'cascade' }),
  code: text('code').notNull(), // 'w640-webp'
  format: text('format').notNull(),
  width: integer('width'),
  height: integer('height'),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  storageKey: text('storage_key').notNull(),
}, (t) => [unique('asset_variant_code_uq').on(t.assetId, t.code)]);

export const assetLocalization = media.table('asset_localization', {
  assetId: uuid('asset_id').notNull().references(() => asset.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  altText: text('alt_text'),
  caption: text('caption'),
  title: text('title'),
}, (t) => [primaryKey({ columns: [t.assetId, t.locale] })]);

export const tag = media.table('tag', {
  id: pk(),
  siteId: uuid('site_id').notNull(),
  name: text('name').notNull(),
}, (t) => [unique('tag_name_uq').on(t.siteId, t.name)]);

export const assetTag = media.table('asset_tag', {
  assetId: uuid('asset_id').notNull().references(() => asset.id, { onDelete: 'cascade' }),
  tagId: uuid('tag_id').notNull().references(() => tag.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.assetId, t.tagId] })]);

export const assetUsage = media.table('asset_usage', {
  assetId: uuid('asset_id').notNull().references(() => asset.id),
  ownerService: text('owner_service').notNull(),
  ownerType: text('owner_type').notNull(),
  ownerId: uuid('owner_id').notNull(),
  fieldPath: text('field_path').notNull(),
}, (t) => [primaryKey({ columns: [t.assetId, t.ownerType, t.ownerId, t.fieldPath] })]);

export const { outboxEvent, processedEvent } = messagingTables(media);
