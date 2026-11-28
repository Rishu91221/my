ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "folder" text NOT NULL DEFAULT '/';
--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "purged_at" timestamp with time zone;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "documents" ADD CONSTRAINT "documents_folder_check" CHECK ("folder" = '/' OR "folder" ~ '^(/[a-z0-9_-]{1,60}){1,6}$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_folder_idx" ON "documents" ("folder");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_retention_idx" ON "documents" ("purged_at", "legal_hold", "retention_policy");
