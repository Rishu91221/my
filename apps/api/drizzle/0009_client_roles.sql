ALTER TABLE "client_users" ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'owner' NOT NULL;
--> statement-breakpoint
ALTER TABLE "client_users" ADD CONSTRAINT "client_users_role_check" CHECK ("role" IN ('owner', 'member', 'viewer'));
