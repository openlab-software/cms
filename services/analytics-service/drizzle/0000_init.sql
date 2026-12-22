CREATE SCHEMA "analytics";
--> statement-breakpoint
CREATE TABLE "analytics"."acquisition_daily" (
	"site_id" uuid NOT NULL,
	"day" date NOT NULL,
	"channel" text NOT NULL,
	"referrer_host" text DEFAULT '' NOT NULL,
	"utm_campaign" text DEFAULT '' NOT NULL,
	"sessions" bigint DEFAULT 0 NOT NULL,
	"visitors" bigint DEFAULT 0 NOT NULL,
	"conversions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "acquisition_daily_site_id_day_channel_referrer_host_utm_campaign_pk" PRIMARY KEY("site_id","day","channel","referrer_host","utm_campaign")
);
--> statement-breakpoint
CREATE TABLE "analytics"."block_daily" (
	"block_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"day" date NOT NULL,
	"impressions" bigint DEFAULT 0 NOT NULL,
	"clicks" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "block_daily_block_id_day_pk" PRIMARY KEY("block_id","day")
);
--> statement-breakpoint
CREATE TABLE "analytics"."event" (
	"event_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"site_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"visitor_id" text,
	"session_id" text,
	"page_id" uuid,
	"page_version_id" uuid,
	"locale" text,
	"path" text NOT NULL,
	"block_id" uuid,
	"block_type" text,
	"collection_code" text,
	"item_ref" text,
	"target" text,
	"referrer_host" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"utm_content" text,
	"utm_term" text,
	"device_type" text,
	"country" text,
	"region" text,
	"city" text,
	"viewport_w" smallint,
	"value_num" double precision,
	"props" jsonb,
	CONSTRAINT "event_occurred_at_event_id_pk" PRIMARY KEY("occurred_at","event_id")
);
--> statement-breakpoint
CREATE TABLE "analytics"."item_daily" (
	"site_id" uuid NOT NULL,
	"collection_code" text NOT NULL,
	"item_ref" text NOT NULL,
	"day" date NOT NULL,
	"detail_views" bigint DEFAULT 0 NOT NULL,
	"cta_clicks" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "item_daily_site_id_collection_code_item_ref_day_pk" PRIMARY KEY("site_id","collection_code","item_ref","day")
);
--> statement-breakpoint
CREATE TABLE "analytics"."not_found_daily" (
	"site_id" uuid NOT NULL,
	"day" date NOT NULL,
	"path" text NOT NULL,
	"hits" bigint DEFAULT 0 NOT NULL,
	"top_referrer" text,
	CONSTRAINT "not_found_daily_site_id_day_path_pk" PRIMARY KEY("site_id","day","path")
);
--> statement-breakpoint
CREATE TABLE "analytics"."page_daily" (
	"site_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"day" date NOT NULL,
	"views" bigint DEFAULT 0 NOT NULL,
	"visitors" bigint DEFAULT 0 NOT NULL,
	"sessions" bigint DEFAULT 0 NOT NULL,
	"entrances" bigint DEFAULT 0 NOT NULL,
	"exits" bigint DEFAULT 0 NOT NULL,
	"bounces" bigint DEFAULT 0 NOT NULL,
	"avg_engaged_seconds" numeric(8, 2),
	"avg_scroll_depth" numeric(5, 2),
	"p75_lcp_ms" integer,
	"p75_inp_ms" integer,
	"p75_cls" numeric(5, 3),
	CONSTRAINT "page_daily_page_id_locale_day_pk" PRIMARY KEY("page_id","locale","day")
);
--> statement-breakpoint
CREATE TABLE "analytics"."redirect_daily" (
	"redirect_id" uuid NOT NULL,
	"day" date NOT NULL,
	"hits" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "redirect_daily_redirect_id_day_pk" PRIMARY KEY("redirect_id","day")
);
--> statement-breakpoint
CREATE INDEX "event_site_type_ix" ON "analytics"."event" USING btree ("site_id","event_type","occurred_at");