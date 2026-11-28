ALTER TABLE "integration_events" ADD COLUMN IF NOT EXISTS "processed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "integration_events" ADD COLUMN IF NOT EXISTS "process_error" text;
