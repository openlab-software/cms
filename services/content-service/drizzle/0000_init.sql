CREATE SCHEMA "content";
--> statement-breakpoint
CREATE SCHEMA "core";
--> statement-breakpoint
CREATE TABLE "content"."approval" (
	"id" uuid PRIMARY KEY NOT NULL,
	"content_kind" text NOT NULL,
	"version_id" uuid NOT NULL,
	"workflow_id" uuid,
	"step_order" smallint,
	"reviewer" text NOT NULL,
	"decision" text NOT NULL,
	"comment" text,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."audit_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text,
	"site_id" uuid,
	"service" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"diff" jsonb
);
--> statement-breakpoint
CREATE TABLE "content"."block" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tree_id" uuid NOT NULL,
	"parent_block_id" uuid,
	"slot_key" text DEFAULT 'children' NOT NULL,
	"sort_key" text NOT NULL,
	"block_type_code" text NOT NULL,
	"name" text,
	"props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"props_schema_version" integer DEFAULT 1 NOT NULL,
	"data_source_id" uuid,
	"anchor_id" text,
	"css_class" text,
	"style_overrides" jsonb,
	"visibility_rule" jsonb,
	"is_locked" boolean DEFAULT false NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"origin_block_id" uuid
);
--> statement-breakpoint
CREATE TABLE "content"."block_layout" (
	"block_id" uuid NOT NULL,
	"breakpoint_code" text NOT NULL,
	"col_start" smallint,
	"col_span" smallint,
	"row_start" smallint,
	"display_order" smallint,
	"is_visible" boolean,
	"align_self" text,
	"justify_self" text,
	"spacing" jsonb,
	"aspect_ratio" text,
	"props_override" jsonb,
	CONSTRAINT "block_layout_block_id_breakpoint_code_pk" PRIMARY KEY("block_id","breakpoint_code")
);
--> statement-breakpoint
CREATE TABLE "content"."block_translation" (
	"block_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"props" jsonb NOT NULL,
	"source_hash" text NOT NULL,
	"translated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"translated_by" text,
	CONSTRAINT "block_translation_block_id_locale_pk" PRIMARY KEY("block_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."block_tree" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_kind" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."block_type" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"is_container" boolean DEFAULT false NOT NULL,
	"props_schema" jsonb NOT NULL,
	"default_props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"supports_data_source" boolean DEFAULT false NOT NULL,
	"renderer_key" text NOT NULL,
	"hydrate" text DEFAULT 'none' NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"icon" text,
	"is_enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."block_type_child_rule" (
	"parent_type_code" text NOT NULL,
	"child_type_code" text NOT NULL,
	"slot_key" text DEFAULT 'children' NOT NULL,
	"max_children" integer,
	CONSTRAINT "block_type_child_rule_parent_type_code_child_type_code_slot_key_pk" PRIMARY KEY("parent_type_code","child_type_code","slot_key")
);
--> statement-breakpoint
CREATE TABLE "content"."block_type_site_config" (
	"site_id" uuid NOT NULL,
	"block_type_code" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"label" text,
	"help_text" text,
	"default_props" jsonb,
	"allowed_template_ids" uuid[],
	CONSTRAINT "block_type_site_config_site_id_block_type_code_pk" PRIMARY KEY("site_id","block_type_code")
);
--> statement-breakpoint
CREATE TABLE "content"."breakpoint" (
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"min_width_px" integer NOT NULL,
	"grid_columns" integer DEFAULT 12 NOT NULL,
	"container_max_px" integer,
	CONSTRAINT "breakpoint_site_id_code_pk" PRIMARY KEY("site_id","code")
);
--> statement-breakpoint
CREATE TABLE "content"."content_reference" (
	"source_block_id" uuid NOT NULL,
	"source_tree_id" uuid NOT NULL,
	"field_path" text NOT NULL,
	"ref_kind" text NOT NULL,
	"ref_id" text NOT NULL,
	CONSTRAINT "content_reference_source_block_id_field_path_pk" PRIMARY KEY("source_block_id","field_path")
);
--> statement-breakpoint
CREATE TABLE "content"."form" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."form_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"form_id" uuid NOT NULL,
	"fields_schema" jsonb NOT NULL,
	"success_action" jsonb NOT NULL,
	"notify_emails" text[],
	"retention_days" integer DEFAULT 365 NOT NULL,
	"captcha_required" boolean DEFAULT true NOT NULL,
	CONSTRAINT "form_version_number_uq" UNIQUE("form_id","version_number"),
	CONSTRAINT "form_version_status_ck" CHECK ("content"."form_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "content"."form_version_translation" (
	"form_version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"strings" jsonb NOT NULL,
	"source_hash" text NOT NULL,
	CONSTRAINT "form_version_translation_form_version_id_locale_pk" PRIMARY KEY("form_version_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."fragment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"placement" jsonb,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."fragment_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"fragment_id" uuid NOT NULL,
	"block_tree_id" uuid NOT NULL,
	CONSTRAINT "fragment_version_number_uq" UNIQUE("fragment_id","version_number"),
	CONSTRAINT "fragment_version_status_ck" CHECK ("content"."fragment_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "core"."locale" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."menu" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."menu_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"menu_version_id" uuid NOT NULL,
	"parent_item_id" uuid,
	"sort_key" text NOT NULL,
	"label" text NOT NULL,
	"link" jsonb NOT NULL,
	"icon_asset_id" uuid,
	"description" text,
	"is_highlighted" boolean DEFAULT false NOT NULL,
	"visibility_rule" jsonb,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."menu_item_translation" (
	"menu_item_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"source_hash" text NOT NULL,
	CONSTRAINT "menu_item_translation_menu_item_id_locale_pk" PRIMARY KEY("menu_item_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."menu_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"menu_id" uuid NOT NULL,
	CONSTRAINT "menu_version_number_uq" UNIQUE("menu_id","version_number"),
	CONSTRAINT "menu_version_status_ck" CHECK ("content"."menu_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "content"."outbox_event" (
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
CREATE TABLE "content"."page" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"parent_page_id" uuid,
	"page_type" text NOT NULL,
	"template_id" uuid,
	"template_follow_mode" text DEFAULT 'LATEST' NOT NULL,
	"theme_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"inactive_behavior" text DEFAULT 'NOT_FOUND' NOT NULL,
	"inactive_redirect_page_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."page_locale" (
	"id" uuid PRIMARY KEY NOT NULL,
	"page_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"slug" text NOT NULL,
	"full_path" text NOT NULL,
	"is_pattern" boolean DEFAULT false NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "page_locale_page_uq" UNIQUE("page_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."page_meta_tag" (
	"id" uuid PRIMARY KEY NOT NULL,
	"page_version_id" uuid NOT NULL,
	"locale" text,
	"tag_kind" text NOT NULL,
	"tag_key" text NOT NULL,
	"tag_value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."page_path_history" (
	"id" uuid PRIMARY KEY NOT NULL,
	"page_locale_id" uuid NOT NULL,
	"old_path" text NOT NULL,
	"new_path" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"redirect_id" uuid
);
--> statement-breakpoint
CREATE TABLE "content"."page_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"page_id" uuid NOT NULL,
	"block_tree_id" uuid NOT NULL,
	"template_version_id" uuid,
	CONSTRAINT "page_version_number_uq" UNIQUE("page_id","version_number"),
	CONSTRAINT "page_version_status_ck" CHECK ("content"."page_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "content"."page_version_locale" (
	"page_version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"meta_title" text,
	"meta_description" text,
	"canonical_url" text,
	"robots_index" boolean DEFAULT true NOT NULL,
	"robots_follow" boolean DEFAULT true NOT NULL,
	"og_title" text,
	"og_description" text,
	"og_image_asset_id" uuid,
	"structured_data" jsonb,
	"sitemap_include" boolean DEFAULT true NOT NULL,
	"sitemap_priority" numeric(2, 1),
	"translation_status" text DEFAULT 'MISSING' NOT NULL,
	CONSTRAINT "page_version_locale_page_version_id_locale_pk" PRIMARY KEY("page_version_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."processed_event" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."redirect" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"source_host" text,
	"source_path" text NOT NULL,
	"match_type" text NOT NULL,
	"case_sensitive" boolean DEFAULT false NOT NULL,
	"target_kind" text NOT NULL,
	"target_url" text,
	"target_page_id" uuid,
	"target_locale" text,
	"status_code" smallint NOT NULL,
	"preserve_query" boolean DEFAULT true NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"origin" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"note" text,
	"hit_count" integer DEFAULT 0 NOT NULL,
	"last_hit_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "redirect_status_code_ck" CHECK ("content"."redirect"."status_code" in ('301', '302', '307', '308', '410'))
);
--> statement-breakpoint
CREATE TABLE "content"."review_comment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"content_kind" text NOT NULL,
	"version_id" uuid NOT NULL,
	"block_id" uuid,
	"parent_id" uuid,
	"author" text NOT NULL,
	"body" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."saved_block" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"block_tree_id" uuid NOT NULL,
	"thumbnail_asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "content"."scheduled_action" (
	"id" uuid PRIMARY KEY NOT NULL,
	"content_kind" text NOT NULL,
	"version_id" uuid NOT NULL,
	"action" text NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "core"."site" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"default_locale" text NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "site_code_unique" UNIQUE("code"),
	CONSTRAINT "site_status_ck" CHECK ("core"."site"."status" in ('ACTIVE', 'MAINTENANCE', 'ARCHIVED'))
);
--> statement-breakpoint
CREATE TABLE "core"."site_domain" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"force_https" boolean DEFAULT true NOT NULL,
	CONSTRAINT "site_domain_hostname_unique" UNIQUE("hostname")
);
--> statement-breakpoint
CREATE TABLE "core"."site_locale" (
	"site_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"url_prefix" text,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"missing_translation_policy" text DEFAULT 'FALLBACK_DEFAULT' NOT NULL,
	CONSTRAINT "site_locale_site_id_locale_pk" PRIMARY KEY("site_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."site_seo_settings" (
	"site_id" uuid PRIMARY KEY NOT NULL,
	"title_template" jsonb NOT NULL,
	"default_og_image_asset_id" uuid,
	"robots_txt" text NOT NULL,
	"organization_jsonld" jsonb
);
--> statement-breakpoint
CREATE TABLE "content"."site_url_policy" (
	"site_id" uuid PRIMARY KEY NOT NULL,
	"trailing_slash" text DEFAULT 'NEVER' NOT NULL,
	"force_lowercase" boolean DEFAULT true NOT NULL,
	"reserved_paths" text[] DEFAULT '{}'::text[] NOT NULL,
	"trash_retention_days" integer DEFAULT 30 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."template" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"page_types" text[],
	"thumbnail_asset_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."template_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"template_id" uuid NOT NULL,
	"block_tree_id" uuid NOT NULL,
	"default_seo" jsonb,
	CONSTRAINT "template_version_number_uq" UNIQUE("template_id","version_number"),
	CONSTRAINT "template_version_status_ck" CHECK ("content"."template_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "content"."theme" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"parent_theme_id" uuid,
	"published_version_id" uuid,
	"draft_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"row_version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."theme_token" (
	"theme_version_id" uuid NOT NULL,
	"token_key" text NOT NULL,
	"token_group" text NOT NULL,
	"mode" text DEFAULT 'LIGHT' NOT NULL,
	"value" text NOT NULL,
	"font_asset_id" uuid,
	CONSTRAINT "theme_token_theme_version_id_token_key_mode_pk" PRIMARY KEY("theme_version_id","token_key","mode")
);
--> statement-breakpoint
CREATE TABLE "content"."theme_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"based_on_version_id" uuid,
	"workflow_id" uuid,
	"current_step" smallint,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"publish_at" timestamp with time zone,
	"unpublish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"superseded_at" timestamp with time zone,
	"change_note" text,
	"content_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"row_version" integer DEFAULT 0 NOT NULL,
	"theme_id" uuid NOT NULL,
	"css_file_key" text,
	CONSTRAINT "theme_version_number_uq" UNIQUE("theme_id","version_number"),
	CONSTRAINT "theme_version_status_ck" CHECK ("content"."theme_version"."status" in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED', 'DISCARDED'))
);
--> statement-breakpoint
CREATE TABLE "content"."version_snapshot" (
	"content_kind" text NOT NULL,
	"version_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"snapshot_hash" text NOT NULL,
	"layout_css" text,
	"layout_css_hash" text,
	"built_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "version_snapshot_content_kind_version_id_locale_pk" PRIMARY KEY("content_kind","version_id","locale")
);
--> statement-breakpoint
CREATE TABLE "content"."workflow" (
	"id" uuid PRIMARY KEY NOT NULL,
	"site_id" uuid NOT NULL,
	"name" text NOT NULL,
	"content_kind" text NOT NULL,
	"page_type" text,
	"path_prefix" text,
	"priority" integer DEFAULT 100 NOT NULL,
	"allow_self_approval" boolean DEFAULT true NOT NULL,
	"review_deadline_days" integer,
	"blocking_checks" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "content"."workflow_step" (
	"workflow_id" uuid NOT NULL,
	"step_order" smallint NOT NULL,
	"name" text NOT NULL,
	"approvers" text[],
	"required_approvals" smallint DEFAULT 1 NOT NULL,
	CONSTRAINT "workflow_step_workflow_id_step_order_pk" PRIMARY KEY("workflow_id","step_order")
);
--> statement-breakpoint
ALTER TABLE "content"."approval" ADD CONSTRAINT "approval_workflow_id_workflow_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "content"."workflow"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block" ADD CONSTRAINT "block_tree_id_block_tree_id_fk" FOREIGN KEY ("tree_id") REFERENCES "content"."block_tree"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block" ADD CONSTRAINT "block_parent_block_id_block_id_fk" FOREIGN KEY ("parent_block_id") REFERENCES "content"."block"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block" ADD CONSTRAINT "block_block_type_code_block_type_code_fk" FOREIGN KEY ("block_type_code") REFERENCES "content"."block_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block_layout" ADD CONSTRAINT "block_layout_block_id_block_id_fk" FOREIGN KEY ("block_id") REFERENCES "content"."block"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block_translation" ADD CONSTRAINT "block_translation_block_id_block_id_fk" FOREIGN KEY ("block_id") REFERENCES "content"."block"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block_type_child_rule" ADD CONSTRAINT "block_type_child_rule_parent_type_code_block_type_code_fk" FOREIGN KEY ("parent_type_code") REFERENCES "content"."block_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block_type_child_rule" ADD CONSTRAINT "block_type_child_rule_child_type_code_block_type_code_fk" FOREIGN KEY ("child_type_code") REFERENCES "content"."block_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."block_type_site_config" ADD CONSTRAINT "block_type_site_config_block_type_code_block_type_code_fk" FOREIGN KEY ("block_type_code") REFERENCES "content"."block_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."form_version" ADD CONSTRAINT "form_version_form_id_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "content"."form"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."form_version_translation" ADD CONSTRAINT "form_version_translation_form_version_id_form_version_id_fk" FOREIGN KEY ("form_version_id") REFERENCES "content"."form_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."fragment_version" ADD CONSTRAINT "fragment_version_fragment_id_fragment_id_fk" FOREIGN KEY ("fragment_id") REFERENCES "content"."fragment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."fragment_version" ADD CONSTRAINT "fragment_version_block_tree_id_block_tree_id_fk" FOREIGN KEY ("block_tree_id") REFERENCES "content"."block_tree"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."menu_item" ADD CONSTRAINT "menu_item_menu_version_id_menu_version_id_fk" FOREIGN KEY ("menu_version_id") REFERENCES "content"."menu_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."menu_item" ADD CONSTRAINT "menu_item_parent_item_id_menu_item_id_fk" FOREIGN KEY ("parent_item_id") REFERENCES "content"."menu_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."menu_item_translation" ADD CONSTRAINT "menu_item_translation_menu_item_id_menu_item_id_fk" FOREIGN KEY ("menu_item_id") REFERENCES "content"."menu_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."menu_version" ADD CONSTRAINT "menu_version_menu_id_menu_id_fk" FOREIGN KEY ("menu_id") REFERENCES "content"."menu"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page" ADD CONSTRAINT "page_parent_page_id_page_id_fk" FOREIGN KEY ("parent_page_id") REFERENCES "content"."page"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page" ADD CONSTRAINT "page_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "content"."template"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page" ADD CONSTRAINT "page_theme_id_theme_id_fk" FOREIGN KEY ("theme_id") REFERENCES "content"."theme"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_locale" ADD CONSTRAINT "page_locale_page_id_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "content"."page"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_meta_tag" ADD CONSTRAINT "page_meta_tag_page_version_id_page_version_id_fk" FOREIGN KEY ("page_version_id") REFERENCES "content"."page_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_path_history" ADD CONSTRAINT "page_path_history_page_locale_id_page_locale_id_fk" FOREIGN KEY ("page_locale_id") REFERENCES "content"."page_locale"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_version" ADD CONSTRAINT "page_version_page_id_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "content"."page"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_version" ADD CONSTRAINT "page_version_block_tree_id_block_tree_id_fk" FOREIGN KEY ("block_tree_id") REFERENCES "content"."block_tree"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_version" ADD CONSTRAINT "page_version_template_version_id_template_version_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "content"."template_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."page_version_locale" ADD CONSTRAINT "page_version_locale_page_version_id_page_version_id_fk" FOREIGN KEY ("page_version_id") REFERENCES "content"."page_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."review_comment" ADD CONSTRAINT "review_comment_parent_id_review_comment_id_fk" FOREIGN KEY ("parent_id") REFERENCES "content"."review_comment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."saved_block" ADD CONSTRAINT "saved_block_block_tree_id_block_tree_id_fk" FOREIGN KEY ("block_tree_id") REFERENCES "content"."block_tree"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."site_domain" ADD CONSTRAINT "site_domain_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "core"."site"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."site_locale" ADD CONSTRAINT "site_locale_site_id_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "core"."site"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."site_locale" ADD CONSTRAINT "site_locale_locale_locale_code_fk" FOREIGN KEY ("locale") REFERENCES "core"."locale"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."template_version" ADD CONSTRAINT "template_version_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "content"."template"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."template_version" ADD CONSTRAINT "template_version_block_tree_id_block_tree_id_fk" FOREIGN KEY ("block_tree_id") REFERENCES "content"."block_tree"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."theme" ADD CONSTRAINT "theme_parent_theme_id_theme_id_fk" FOREIGN KEY ("parent_theme_id") REFERENCES "content"."theme"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."theme_token" ADD CONSTRAINT "theme_token_theme_version_id_theme_version_id_fk" FOREIGN KEY ("theme_version_id") REFERENCES "content"."theme_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."theme_version" ADD CONSTRAINT "theme_version_theme_id_theme_id_fk" FOREIGN KEY ("theme_id") REFERENCES "content"."theme"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content"."workflow_step" ADD CONSTRAINT "workflow_step_workflow_id_workflow_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "content"."workflow"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "approval_version_ix" ON "content"."approval" USING btree ("content_kind","version_id");--> statement-breakpoint
CREATE INDEX "audit_log_entity_ix" ON "core"."audit_log" USING btree ("entity_type","entity_id","occurred_at");--> statement-breakpoint
CREATE INDEX "block_children_ix" ON "content"."block" USING btree ("tree_id","parent_block_id","slot_key","sort_key");--> statement-breakpoint
CREATE UNIQUE INDEX "block_anchor_ux" ON "content"."block" USING btree ("tree_id","anchor_id") WHERE anchor_id is not null;--> statement-breakpoint
CREATE INDEX "content_reference_target_ix" ON "content"."content_reference" USING btree ("ref_kind","ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX "form_code_ux" ON "content"."form" USING btree ("site_id","code") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "form_version_one_open_ux" ON "content"."form_version" USING btree ("form_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "form_version_one_published_ux" ON "content"."form_version" USING btree ("form_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "form_version_scheduled_ix" ON "content"."form_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';--> statement-breakpoint
CREATE UNIQUE INDEX "fragment_code_ux" ON "content"."fragment" USING btree ("site_id","code") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "fragment_version_one_open_ux" ON "content"."fragment_version" USING btree ("fragment_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "fragment_version_one_published_ux" ON "content"."fragment_version" USING btree ("fragment_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "fragment_version_scheduled_ix" ON "content"."fragment_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';--> statement-breakpoint
CREATE UNIQUE INDEX "menu_code_ux" ON "content"."menu" USING btree ("site_id","code") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "menu_version_one_open_ux" ON "content"."menu_version" USING btree ("menu_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "menu_version_one_published_ux" ON "content"."menu_version" USING btree ("menu_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "menu_version_scheduled_ix" ON "content"."menu_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';--> statement-breakpoint
CREATE INDEX "outbox_event_pending_ix" ON "content"."outbox_event" USING btree ("occurred_at") WHERE published_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "page_locale_path_ux" ON "content"."page_locale" USING btree ("site_id","locale","full_path") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "page_version_one_open_ux" ON "content"."page_version" USING btree ("page_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "page_version_one_published_ux" ON "content"."page_version" USING btree ("page_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "page_version_scheduled_ix" ON "content"."page_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';--> statement-breakpoint
CREATE UNIQUE INDEX "redirect_exact_ux" ON "content"."redirect" USING btree ("site_id",lower("source_path")) WHERE match_type = 'EXACT' and deleted_at is null;--> statement-breakpoint
CREATE INDEX "scheduled_action_due_ix" ON "content"."scheduled_action" USING btree ("run_at") WHERE status = 'PENDING';--> statement-breakpoint
CREATE UNIQUE INDEX "template_code_ux" ON "content"."template" USING btree ("site_id","code") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "template_version_one_open_ux" ON "content"."template_version" USING btree ("template_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "template_version_one_published_ux" ON "content"."template_version" USING btree ("template_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "template_version_scheduled_ix" ON "content"."template_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';--> statement-breakpoint
CREATE UNIQUE INDEX "theme_version_one_open_ux" ON "content"."theme_version" USING btree ("theme_id") WHERE status in ('DRAFT', 'IN_REVIEW', 'APPROVED', 'SCHEDULED');--> statement-breakpoint
CREATE UNIQUE INDEX "theme_version_one_published_ux" ON "content"."theme_version" USING btree ("theme_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "theme_version_scheduled_ix" ON "content"."theme_version" USING btree ("publish_at") WHERE status = 'SCHEDULED';