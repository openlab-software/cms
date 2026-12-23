CREATE SCHEMA "engagement";
--> statement-breakpoint
CREATE TABLE "engagement"."consent_record" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"subject_kind" text NOT NULL,
	"subject_id" text NOT NULL,
	"purpose" text NOT NULL,
	"granted" boolean NOT NULL,
	"policy_version" text NOT NULL,
	"text_shown_hash" text NOT NULL,
	"ip_hash" text,
	"user_agent" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "engagement"."data_subject_request" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"requester_email" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"handled_by" text,
	"service_confirmations" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "engagement"."email_template" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"locale" text NOT NULL,
	"subject" text NOT NULL,
	"body_mjml" text NOT NULL,
	"variables" text[] DEFAULT '{}'::text[] NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "email_template_uq" UNIQUE("site_id","code","locale","version")
);
--> statement-breakpoint
CREATE TABLE "engagement"."form_submission" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"form_id" uuid NOT NULL,
	"form_version_id" uuid NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"page_id" uuid,
	"locale" text,
	"data_encrypted" "bytea" NOT NULL,
	"data_search" jsonb,
	"triage_status" text DEFAULT 'NEW' NOT NULL,
	"assignee" text,
	"internal_notes" text,
	"purge_after" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "engagement"."newsletter_list" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"double_opt_in" boolean DEFAULT true NOT NULL,
	"connection_id" uuid,
	"external_list_ref" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "newsletter_list_code_uq" UNIQUE("site_id","code")
);
--> statement-breakpoint
CREATE TABLE "engagement"."outbox_event" (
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
CREATE TABLE "engagement"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "engagement"."retention_policy" (
	"site_id" uuid NOT NULL,
	"data_kind" text NOT NULL,
	"retention_days" integer NOT NULL,
	CONSTRAINT "retention_policy_site_id_data_kind_pk" PRIMARY KEY("site_id","data_kind")
);
--> statement-breakpoint
CREATE TABLE "engagement"."subscriber" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"email_normalized" text NOT NULL,
	"name" text,
	"locale" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriber_email_uq" UNIQUE("site_id","email_normalized")
);
--> statement-breakpoint
CREATE TABLE "engagement"."subscription" (
	"subscriber_id" uuid NOT NULL,
	"list_id" uuid NOT NULL,
	"status" text NOT NULL,
	"confirm_token_hash" text,
	"confirm_expires_at" timestamp with time zone,
	"subscribed_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	"source_page_id" uuid,
	"source_block_id" uuid,
	"utm" jsonb,
	CONSTRAINT "subscription_subscriber_id_list_id_pk" PRIMARY KEY("subscriber_id","list_id")
);
--> statement-breakpoint
ALTER TABLE "engagement"."subscription" ADD CONSTRAINT "subscription_subscriber_id_subscriber_id_fk" FOREIGN KEY ("subscriber_id") REFERENCES "engagement"."subscriber"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engagement"."subscription" ADD CONSTRAINT "subscription_list_id_newsletter_list_id_fk" FOREIGN KEY ("list_id") REFERENCES "engagement"."newsletter_list"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_subject_ix" ON "engagement"."consent_record" USING btree ("subject_kind","subject_id");--> statement-breakpoint
CREATE INDEX "form_submission_form_ix" ON "engagement"."form_submission" USING btree ("form_id","submitted_at");--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "engagement"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;