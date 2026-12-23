CREATE SCHEMA "media";
--> statement-breakpoint
CREATE TABLE "media"."asset" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"folder_id" uuid,
	"kind" text NOT NULL,
	"original_filename" text NOT NULL,
	"public_slug" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"checksum_sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"width" integer,
	"height" integer,
	"duration_ms" integer,
	"focal_x" numeric(4, 3),
	"focal_y" numeric(4, 3),
	"title" text,
	"default_alt" text,
	"caption" text,
	"credits" text,
	"license" text,
	"license_expires_at" timestamp with time zone,
	"status" text DEFAULT 'UPLOADING' NOT NULL,
	"is_downloadable" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media"."asset_localization" (
	"asset_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"alt_text" text,
	"caption" text,
	"title" text,
	CONSTRAINT "asset_localization_asset_id_locale_pk" PRIMARY KEY("asset_id","locale")
);
--> statement-breakpoint
CREATE TABLE "media"."asset_tag" (
	"asset_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "asset_tag_asset_id_tag_id_pk" PRIMARY KEY("asset_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "media"."asset_usage" (
	"asset_id" uuid NOT NULL,
	"owner_service" text NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"field_path" text NOT NULL,
	CONSTRAINT "asset_usage_asset_id_owner_type_owner_id_field_path_pk" PRIMARY KEY("asset_id","owner_type","owner_id","field_path")
);
--> statement-breakpoint
CREATE TABLE "media"."asset_variant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"asset_id" uuid NOT NULL,
	"code" text NOT NULL,
	"format" text NOT NULL,
	"width" integer,
	"height" integer,
	"size_bytes" bigint NOT NULL,
	"storage_key" text NOT NULL,
	CONSTRAINT "asset_variant_code_uq" UNIQUE("asset_id","code")
);
--> statement-breakpoint
CREATE TABLE "media"."folder" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"path" text NOT NULL,
	CONSTRAINT "folder_path_uq" UNIQUE("site_id","path")
);
--> statement-breakpoint
CREATE TABLE "media"."outbox_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"aggregate_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media"."tag" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "tag_name_uq" UNIQUE("site_id","name")
);
--> statement-breakpoint
ALTER TABLE "media"."asset" ADD CONSTRAINT "asset_folder_id_folder_id_fk" FOREIGN KEY ("folder_id") REFERENCES "media"."folder"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media"."asset_localization" ADD CONSTRAINT "asset_localization_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "media"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media"."asset_tag" ADD CONSTRAINT "asset_tag_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "media"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media"."asset_tag" ADD CONSTRAINT "asset_tag_tag_id_tag_id_fk" FOREIGN KEY ("tag_id") REFERENCES "media"."tag"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media"."asset_usage" ADD CONSTRAINT "asset_usage_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "media"."asset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media"."asset_variant" ADD CONSTRAINT "asset_variant_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "media"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_checksum_ux" ON "media"."asset" USING btree ("site_id","checksum_sha256") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "media"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;