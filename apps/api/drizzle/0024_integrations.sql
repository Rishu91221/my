CREATE TABLE IF NOT EXISTS "integration_events" (
  "id" text PRIMARY KEY NOT NULL,
  "provider" text NOT NULL,
  "type" text NOT NULL,
  "payload" jsonb NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "oauth_states" (
  "state" text PRIMARY KEY NOT NULL,
  "provider" text NOT NULL,
  "verifier" text NOT NULL,
  "actor" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "oauth_connections" (
  "provider" text PRIMARY KEY NOT NULL,
  "access_token_enc" text,
  "refresh_token_enc" text,
  "expires_at" timestamp with time zone,
  "scopes" text NOT NULL,
  "connected_by" text NOT NULL,
  "connected_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone
);
