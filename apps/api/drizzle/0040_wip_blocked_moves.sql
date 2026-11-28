-- Moves refused because the target column was at its WIP limit (blueprint section 9).
CREATE TABLE IF NOT EXISTS "project_wip_blocks" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "project_id" integer NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "task_id" integer NOT NULL REFERENCES "project_tasks"("id") ON DELETE CASCADE,
  "from_status" text NOT NULL,
  "to_status" text NOT NULL,
  "limit_at_block" integer NOT NULL,
  "count_at_block" integer NOT NULL,
  "actor" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_wip_blocks_status_check" CHECK ("from_status" IN ('todo', 'doing', 'blocked', 'done') AND "to_status" IN ('todo', 'doing', 'blocked', 'done'))
);
