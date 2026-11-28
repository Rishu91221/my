-- Blueprint sections 10, 14 and 15: editable role grants, saved SEO keywords, landing page visits and
-- campaign landing paths. All tables carry tenant_id from the start (blueprint section 22).

CREATE TABLE IF NOT EXISTS "role_permission_grants" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY NOT NULL,
  "role" text NOT NULL,
  "permission" text NOT NULL,
  "granted" boolean NOT NULL DEFAULT true,
  "updated_by" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "role_permission_grants_key" ON "role_permission_grants" ("tenant_id", "role", "permission");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "seo_keywords" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY NOT NULL,
  "keyword" text NOT NULL,
  "normalized" text NOT NULL,
  "target_path" text,
  "intent" text NOT NULL DEFAULT 'informational',
  "priority" text NOT NULL DEFAULT 'medium',
  "status" text NOT NULL DEFAULT 'active',
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "seo_keywords_tenant_normalized_key" ON "seo_keywords" ("tenant_id", "normalized");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "page_visits" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" bigserial PRIMARY KEY NOT NULL,
  "path" text NOT NULL,
  "utm_source" text,
  "utm_campaign" text,
  "visited_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "page_visits_path_idx" ON "page_visits" ("tenant_id", "path", "visited_at");
--> statement-breakpoint
ALTER TABLE IF EXISTS "campaigns" ADD COLUMN IF NOT EXISTS "landing_path" text;
