CREATE SCHEMA "plugin";
--> statement-breakpoint
CREATE TABLE "plugin"."installation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"plugin_id" text NOT NULL,
	"version" text NOT NULL,
	"status" text NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"secret_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"granted_permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"last_error" text,
	"installed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "installation_site_plugin_uq" UNIQUE("site_id","plugin_id")
);
--> statement-breakpoint
CREATE TABLE "plugin"."installation_resource" (
	"installation_id" uuid NOT NULL,
	"contribution_key" text NOT NULL,
	"owner_service" text NOT NULL,
	"resource_kind" text NOT NULL,
	"resource_id" text NOT NULL,
	"contribution_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "installation_resource_installation_id_contribution_key_pk" PRIMARY KEY("installation_id","contribution_key")
);
--> statement-breakpoint
CREATE TABLE "plugin"."lifecycle_step" (
	"id" uuid PRIMARY KEY NOT NULL,
	"installation_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"contribution_key" text,
	"status" text NOT NULL,
	"detail" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "plugin"."outbox_event" (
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
CREATE TABLE "plugin"."plugin_package" (
	"id" text NOT NULL,
	"version" text NOT NULL,
	"plugin_api_version" integer NOT NULL,
	"core_compat" text NOT NULL,
	"name" text NOT NULL,
	"summary" text NOT NULL,
	"category" text NOT NULL,
	"publisher" text NOT NULL,
	"icon_url" text,
	"manifest" jsonb NOT NULL,
	"source" text DEFAULT 'BUNDLED' NOT NULL,
	"checksum" text NOT NULL,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plugin_package_id_version_pk" PRIMARY KEY("id","version")
);
--> statement-breakpoint
CREATE TABLE "plugin"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plugin"."installation_resource" ADD CONSTRAINT "installation_resource_installation_id_installation_id_fk" FOREIGN KEY ("installation_id") REFERENCES "plugin"."installation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plugin"."lifecycle_step" ADD CONSTRAINT "lifecycle_step_installation_id_installation_id_fk" FOREIGN KEY ("installation_id") REFERENCES "plugin"."installation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lifecycle_step_installation_ix" ON "plugin"."lifecycle_step" USING btree ("installation_id","started_at");--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "plugin"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;