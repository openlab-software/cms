CREATE SCHEMA "integration";
--> statement-breakpoint
CREATE TABLE "integration"."connection" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"connector_id" text NOT NULL,
	"name" text NOT NULL,
	"config" jsonb NOT NULL,
	"secret_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"mode" text DEFAULT 'SIMULATION' NOT NULL,
	"primary_for" text[] DEFAULT '{}'::text[] NOT NULL,
	"schedule_cron" text,
	"sync_cursor" text,
	"allowed_hosts" text[] DEFAULT '{}'::text[] NOT NULL,
	"health" text DEFAULT 'UNKNOWN' NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "integration"."connector" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"version" text NOT NULL,
	"contract_version" text NOT NULL,
	"capabilities" text[] NOT NULL,
	"manifest" jsonb NOT NULL,
	"module_code" text,
	"installed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integration"."delivery" (
	"id" uuid PRIMARY KEY NOT NULL,
	"subscription_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"last_status_code" integer,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	CONSTRAINT "delivery_once_uq" UNIQUE("subscription_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "integration"."event_log" (
	"sequence" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"type" text NOT NULL,
	"subject" text NOT NULL,
	"cloud_event" jsonb NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "event_log_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "integration"."event_subscription" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"event_types" text[] NOT NULL,
	"filter" jsonb,
	"target_kind" text NOT NULL,
	"webhook_url" text,
	"secret_ref" text,
	"connection_id" uuid,
	"action" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "integration"."external_ref" (
	"entity" text NOT NULL,
	"internal_id" uuid NOT NULL,
	"system" text NOT NULL,
	"external_id" text NOT NULL,
	"connection_id" uuid,
	"last_synced_hash" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "external_ref_entity_system_external_id_pk" PRIMARY KEY("entity","system","external_id"),
	CONSTRAINT "external_ref_internal_uq" UNIQUE("entity","internal_id","system")
);
--> statement-breakpoint
CREATE TABLE "integration"."field_mapping" (
	"connection_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"direction" text NOT NULL,
	"version" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"expression" jsonb NOT NULL,
	"sample_payload" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "field_mapping_connection_id_entity_direction_version_pk" PRIMARY KEY("connection_id","entity","direction","version")
);
--> statement-breakpoint
CREATE TABLE "integration"."inbox_message" (
	"id" uuid PRIMARY KEY NOT NULL,
	"connection_id" uuid,
	"source" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "inbox_dedupe_uq" UNIQUE("source","dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "integration"."outbox_event" (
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
CREATE TABLE "integration"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integration"."sync_run" (
	"id" uuid PRIMARY KEY NOT NULL,
	"connection_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"mode" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'RUNNING' NOT NULL,
	"read_count" integer,
	"created_count" integer,
	"updated_count" integer,
	"deactivated_count" integer,
	"failed_count" integer,
	"cursor_before" text,
	"cursor_after" text,
	"report_key" text
);
--> statement-breakpoint
ALTER TABLE "integration"."connection" ADD CONSTRAINT "connection_connector_id_connector_id_fk" FOREIGN KEY ("connector_id") REFERENCES "integration"."connector"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration"."delivery" ADD CONSTRAINT "delivery_subscription_id_event_subscription_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "integration"."event_subscription"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration"."field_mapping" ADD CONSTRAINT "field_mapping_connection_id_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "integration"."connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration"."sync_run" ADD CONSTRAINT "sync_run_connection_id_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "integration"."connection"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_due_ix" ON "integration"."delivery" USING btree ("next_attempt_at") WHERE status in ('PENDING','RETRYING');--> statement-breakpoint
CREATE INDEX "event_log_time_ix" ON "integration"."event_log" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "inbox_pending_ix" ON "integration"."inbox_message" USING btree ("received_at") WHERE status = 'PENDING';--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "integration"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;