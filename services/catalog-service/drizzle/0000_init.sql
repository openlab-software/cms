CREATE SCHEMA "catalog";
--> statement-breakpoint
CREATE TABLE "catalog"."collection" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"item_schema" jsonb NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"source_kind" text NOT NULL,
	"connection_id" uuid,
	"external_entity" text,
	"cache_ttl_seconds" integer DEFAULT 300 NOT NULL,
	"stale_while_revalidate_seconds" integer DEFAULT 3600 NOT NULL,
	"detail_route_pattern" text,
	"module_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "collection_source_kind_ck" CHECK ("catalog"."collection"."source_kind" in ('INTERNAL', 'EXTERNAL', 'MIRRORED'))
);
--> statement-breakpoint
CREATE TABLE "catalog"."data_source" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"collection_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"query" jsonb NOT NULL,
	"result_shape" text DEFAULT 'LIST' NOT NULL,
	"cache_ttl_seconds" integer,
	"timeout_ms" integer DEFAULT 2000 NOT NULL,
	"on_error" text DEFAULT 'STALE' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog"."data_source_param" (
	"data_source_id" uuid NOT NULL,
	"name" text NOT NULL,
	"source" text NOT NULL,
	"source_key" text,
	"default_value" text,
	"sample_value" text,
	CONSTRAINT "data_source_param_data_source_id_name_pk" PRIMARY KEY("data_source_id","name")
);
--> statement-breakpoint
CREATE TABLE "catalog"."item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"collection_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"slug" text,
	"external_system" text,
	"external_id" text,
	"data" jsonb NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp with time zone,
	"sort_key" text,
	"source_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog"."item_relation" (
	"from_item_id" uuid NOT NULL,
	"field" text NOT NULL,
	"to_item_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "item_relation_from_item_id_field_to_item_id_pk" PRIMARY KEY("from_item_id","field","to_item_id")
);
--> statement-breakpoint
CREATE TABLE "catalog"."item_translation" (
	"item_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"data" jsonb NOT NULL,
	"source_hash" text NOT NULL,
	CONSTRAINT "item_translation_item_id_locale_pk" PRIMARY KEY("item_id","locale")
);
--> statement-breakpoint
CREATE TABLE "catalog"."outbox_event" (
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
CREATE TABLE "catalog"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog"."data_source" ADD CONSTRAINT "data_source_collection_id_collection_id_fk" FOREIGN KEY ("collection_id") REFERENCES "catalog"."collection"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."data_source_param" ADD CONSTRAINT "data_source_param_data_source_id_data_source_id_fk" FOREIGN KEY ("data_source_id") REFERENCES "catalog"."data_source"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."item" ADD CONSTRAINT "item_collection_id_collection_id_fk" FOREIGN KEY ("collection_id") REFERENCES "catalog"."collection"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."item_relation" ADD CONSTRAINT "item_relation_from_item_id_item_id_fk" FOREIGN KEY ("from_item_id") REFERENCES "catalog"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."item_relation" ADD CONSTRAINT "item_relation_to_item_id_item_id_fk" FOREIGN KEY ("to_item_id") REFERENCES "catalog"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."item_translation" ADD CONSTRAINT "item_translation_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "catalog"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_code_ux" ON "catalog"."collection" USING btree ("site_id","code") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "item_slug_ux" ON "catalog"."item" USING btree ("collection_id","slug") WHERE slug is not null and deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "item_external_ux" ON "catalog"."item" USING btree ("collection_id","external_system","external_id") WHERE external_id is not null;--> statement-breakpoint
CREATE INDEX "item_data_gin" ON "catalog"."item" USING gin ("data");--> statement-breakpoint
CREATE INDEX "item_listing_ix" ON "catalog"."item" USING btree ("collection_id","status","sort_key");--> statement-breakpoint
CREATE INDEX "item_relation_reverse_ix" ON "catalog"."item_relation" USING btree ("to_item_id","field");--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "catalog"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;