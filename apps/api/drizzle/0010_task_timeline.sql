ALTER TABLE "project_tasks" ADD COLUMN IF NOT EXISTS "start_date" text;
--> statement-breakpoint
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_start_date_format" CHECK ("start_date" IS NULL OR "start_date" ~ '^\d{4}-\d{2}-\d{2}$');
