CREATE TABLE IF NOT EXISTS "direct_messages" (
  "id" serial PRIMARY KEY,
  "sender_username" text NOT NULL,
  "recipient_username" text NOT NULL,
  "thread_key" text NOT NULL,
  "body" text NOT NULL,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "direct_messages_not_self" CHECK ("sender_username" <> "recipient_username"),
  CONSTRAINT "direct_messages_body_length" CHECK (char_length("body") BETWEEN 1 AND 4000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "direct_messages_recipient_idx" ON "direct_messages" ("recipient_username", "read_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "direct_messages_thread_idx" ON "direct_messages" ("thread_key", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "channels" (
  "id" serial PRIMARY KEY,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "channels_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "channels_slug_key" ON "channels" ("slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "channel_members" (
  "id" serial PRIMARY KEY,
  "channel_id" integer NOT NULL REFERENCES "channels"("id"),
  "username" text NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "channel_members_key" ON "channel_members" ("channel_id", "username");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "channel_messages" (
  "id" serial PRIMARY KEY,
  "channel_id" integer NOT NULL REFERENCES "channels"("id"),
  "author_username" text NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "channel_messages_body_length" CHECK (char_length("body") BETWEEN 1 AND 4000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "channel_messages_channel_idx" ON "channel_messages" ("channel_id", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meetings" (
  "id" serial PRIMARY KEY,
  "title" text NOT NULL,
  "organizer_username" text NOT NULL,
  "starts_at" timestamp with time zone NOT NULL,
  "duration_minutes" integer NOT NULL,
  "project_id" integer REFERENCES "projects"("id"),
  "video_url" text,
  "status" text DEFAULT 'scheduled' NOT NULL,
  "cancelled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "meetings_duration_range" CHECK ("duration_minutes" BETWEEN 15 AND 240),
  CONSTRAINT "meetings_status_check" CHECK ("status" IN ('scheduled', 'cancelled')),
  CONSTRAINT "meetings_video_https" CHECK ("video_url" IS NULL OR "video_url" LIKE 'https://%')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meetings_starts_idx" ON "meetings" ("starts_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meeting_attendees" (
  "id" serial PRIMARY KEY,
  "meeting_id" integer NOT NULL REFERENCES "meetings"("id"),
  "username" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "meeting_attendees_key" ON "meeting_attendees" ("meeting_id", "username");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meeting_attendees_user_idx" ON "meeting_attendees" ("username");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "id" serial PRIMARY KEY,
  "username" text NOT NULL,
  "kind" text NOT NULL,
  "in_app" boolean DEFAULT true NOT NULL,
  "email" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "notification_preferences_kind_check" CHECK ("kind" IN ('direct_message', 'channel_message', 'project_message', 'meeting_invite', 'meeting_cancelled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notification_preferences_key" ON "notification_preferences" ("username", "kind");
