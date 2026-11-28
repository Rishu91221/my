CREATE TABLE IF NOT EXISTS "consultations" (
  "id" serial PRIMARY KEY,
  "name" text NOT NULL,
  "email" text,
  "phone" text,
  "email_hash" text,
  "topic" text,
  "starts_at" timestamp with time zone NOT NULL,
  "status" text DEFAULT 'requested' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "consultations_active_slot_key" ON "consultations" ("starts_at") WHERE "status" <> 'cancelled';
