CREATE TABLE "plugin"."plugin_package_file" (
	"plugin_id" text NOT NULL,
	"version" text NOT NULL,
	"path" text NOT NULL,
	"content" text NOT NULL,
	"sha256" text NOT NULL,
	CONSTRAINT "plugin_package_file_plugin_id_version_path_pk" PRIMARY KEY("plugin_id","version","path")
);
--> statement-breakpoint
ALTER TABLE "plugin"."installation" ADD COLUMN "backend_url" text;