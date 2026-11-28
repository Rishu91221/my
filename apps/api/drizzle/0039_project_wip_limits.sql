-- WIP limits per project board column (blueprint section 9). A row exists only when a limit is set.
CREATE TABLE IF NOT EXISTS "project_wip_limits" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "project_id" integer NOT NULL REFERENCES "projects"("id"),
  "status" text NOT NULL,
  "max_cards" integer NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_wip_limits_status_check" CHECK ("status" IN ('todo', 'doing', 'blocked', 'done')),
  CONSTRAINT "project_wip_limits_max_check" CHECK ("max_cards" BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_wip_limits_key" ON "project_wip_limits" ("project_id", "status");
