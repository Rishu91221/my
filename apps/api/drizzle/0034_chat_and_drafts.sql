-- Abandoned enquiry recovery (with consent) and live chat (blueprint section 5). Tenant-scoped (sections 22, 28, 29).
-- Personal fields are encrypted with the application key, the same way leads are (src/common/crypto.ts).
CREATE TABLE IF NOT EXISTS "enquiry_drafts" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "token" text NOT NULL,
  "name_enc" text,
  "email_enc" text,
  "email_hash" text NOT NULL,
  "message_enc" text,
  "consent_at" timestamp with time zone NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "reminder_due_at" timestamp with time zone NOT NULL,
  "reminder_sent_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "enquiry_drafts_status_check" CHECK ("status" IN ('pending', 'reminded', 'withdrawn', 'expired', 'submitted'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enquiry_drafts_token_key" ON "enquiry_drafts" ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enquiry_drafts_due_idx" ON "enquiry_drafts" ("status", "reminder_due_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chat_sessions" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "token" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "handled_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
  "closed_at" timestamp with time zone,
  CONSTRAINT "chat_sessions_status_check" CHECK ("status" IN ('open', 'closed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "chat_sessions_token_key" ON "chat_sessions" ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_sessions_status_idx" ON "chat_sessions" ("tenant_id", "status", "last_message_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chat_messages" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "session_id" integer NOT NULL REFERENCES "chat_sessions"("id") ON DELETE CASCADE,
  "author" text NOT NULL,
  "body_enc" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_messages_author_check" CHECK ("author" IN ('visitor', 'agent'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_messages_session_idx" ON "chat_messages" ("session_id", "id");
