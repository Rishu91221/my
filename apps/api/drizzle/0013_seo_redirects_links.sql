CREATE TABLE IF NOT EXISTS "redirects" (
  "id" serial PRIMARY KEY,
  "from_path" text NOT NULL,
  "to_path" text NOT NULL,
  "status_code" integer NOT NULL DEFAULT 301 CHECK ("status_code" IN (301, 302, 307, 308)),
  "active" boolean NOT NULL DEFAULT true,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "redirects_from_path_key" ON "redirects" ("from_path");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "link_checks" (
  "id" serial PRIMARY KEY,
  "path" text NOT NULL,
  "status_code" integer,
  "ok" boolean NOT NULL,
  "error" text,
  "checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "link_checks_path_key" ON "link_checks" ("path");
