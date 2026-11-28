CREATE TABLE IF NOT EXISTS "content_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"revision_no" integer NOT NULL,
	"data" jsonb NOT NULL,
	"status" text NOT NULL,
	"scheduled_at" timestamp with time zone,
	"authored_by" text NOT NULL,
	"published_by" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_revisions_key_no_unique" UNIQUE("key", "revision_no")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_revisions_status_idx" ON "content_revisions" ("status", "scheduled_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_risks" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL REFERENCES "projects"("id"),
	"title" text NOT NULL,
	"likelihood" integer NOT NULL CHECK ("likelihood" BETWEEN 1 AND 5),
	"impact" integer NOT NULL CHECK ("impact" BETWEEN 1 AND 5),
	"status" text DEFAULT 'open' NOT NULL,
	"owner" text,
	"mitigation" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "change_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL REFERENCES "projects"("id"),
	"title" text NOT NULL,
	"description" text,
	"budget_impact_minor" bigint DEFAULT 0 NOT NULL,
	"scope_impact" text,
	"status" text DEFAULT 'requested' NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "offboarding_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL REFERENCES "employees"("id"),
	"item" text NOT NULL,
	"completed_by" text NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offboarding_employee_item_unique" UNIQUE("employee_id", "item")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "attendance_punches" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL REFERENCES "employees"("id"),
	"kind" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"recorded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "attendance_employee_at_idx" ON "attendance_punches" ("employee_id", "at");
