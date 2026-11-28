ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "before" jsonb;
--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "after" jsonb;
