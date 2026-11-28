CREATE TABLE IF NOT EXISTS "privacy_requests" (
  "id" serial PRIMARY KEY,
  "kind" text NOT NULL CHECK ("kind" IN ('export', 'erase')),
  "status" text NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'completed', 'rejected')),
  "email_hash" text NOT NULL,
  "email_enc" text NOT NULL,
  "contact_id" integer REFERENCES "contacts" ("id"),
  "note" text,
  "handled_by" text,
  "handled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "privacy_requests_status_idx" ON "privacy_requests" ("status", "created_at");
