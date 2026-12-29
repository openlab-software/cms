CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE TABLE "identity"."site_membership" (
	"site_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "site_membership_site_id_user_id_pk" PRIMARY KEY("site_id","user_id"),
	CONSTRAINT "site_membership_role_ck" CHECK ("identity"."site_membership"."role" in ('VIEWER', 'EDITOR', 'PUBLISHER', 'ADMIN'))
);
--> statement-breakpoint
CREATE TABLE "identity"."user_account" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
ALTER TABLE "identity"."site_membership" ADD CONSTRAINT "site_membership_user_id_user_account_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."user_account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_membership_user_ix" ON "identity"."site_membership" USING btree ("user_id");