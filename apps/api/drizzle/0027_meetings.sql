-- Migration 0019 created a messaging table also named "meetings" (organizer, duration, status). This migration
-- creates the calendar meetings table under that name, so the messaging table is moved aside first. Its rows,
-- indexes, sequence and foreign keys move with it. Guarded: a no-op when the table already has the calendar shape.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'meetings' AND column_name = 'organizer_username') THEN
    ALTER TABLE "meetings" RENAME TO "internal_meetings";
    ALTER INDEX IF EXISTS "meetings_pkey" RENAME TO "internal_meetings_pkey";
    ALTER SEQUENCE IF EXISTS "meetings_id_seq" RENAME TO "internal_meetings_id_seq";
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meetings" (
  "id" serial PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL DEFAULT 'default',
  "contact_id" integer REFERENCES "contacts"("id"),
  "title" text NOT NULL,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone NOT NULL,
  "location" text,
  "description" text,
  "attendees" text,
  "calendar_id" text,
  "calendar_sync_state" text NOT NULL DEFAULT 'none',
  "calendar_attempts" integer NOT NULL DEFAULT 0,
  "calendar_attempted_at" timestamp with time zone,
  "calendar_error" text,
  "send_invites" boolean NOT NULL DEFAULT false,
  "google_event_id" text,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meetings_tenant_idx" ON "meetings" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meetings_sync_idx" ON "meetings" ("calendar_sync_state");
