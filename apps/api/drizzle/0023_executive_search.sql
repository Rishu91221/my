CREATE TABLE IF NOT EXISTS "strategic_objectives" (
  "id" serial PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "metric" text NOT NULL,
  "target" double precision NOT NULL,
  "period_end" timestamp with time zone NOT NULL,
  "created_by" text NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dashboard_layouts" (
  "id" serial PRIMARY KEY NOT NULL,
  "username" text NOT NULL UNIQUE,
  "layout" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
