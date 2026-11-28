-- Tenant isolation for direct messages, team channels and internal meetings (blueprint section 22).
-- Existing rows take the 'default' tenant, which is the tenant they were written under.
ALTER TABLE IF EXISTS "direct_messages" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "channels" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "internal_meetings" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "channel_members" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "channel_messages" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "meeting_attendees" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE IF EXISTS "notification_preferences" ADD COLUMN IF NOT EXISTS "tenant_id" text NOT NULL DEFAULT 'default';
--> statement-breakpoint
DROP INDEX IF EXISTS "channels_slug_key";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "channels_slug_key" ON "channels" ("tenant_id", "slug");
