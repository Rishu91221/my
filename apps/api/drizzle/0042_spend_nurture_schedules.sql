-- Monthly spend and revenue per channel (blueprint section 15). One row per tenant, channel and month.
CREATE TABLE IF NOT EXISTS "channel_performance" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "channel" text NOT NULL,
  "period" text NOT NULL,
  "spend_minor" bigint NOT NULL DEFAULT 0,
  "revenue_minor" bigint NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "channel_performance_period_check" CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "channel_performance_amount_check" CHECK ("spend_minor" >= 0 AND "revenue_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "channel_performance_key" ON "channel_performance" ("tenant_id", "channel", "period");
--> statement-breakpoint
-- Per-employee schedule overrides (blueprint section 10). NULL means use the tenant schedule.
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "schedule_start_minute" integer;
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "schedule_grace_minutes" integer;
--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_schedule_start_check" CHECK ("schedule_start_minute" IS NULL OR "schedule_start_minute" BETWEEN 0 AND 1439);
--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_schedule_grace_check" CHECK ("schedule_grace_minutes" IS NULL OR "schedule_grace_minutes" BETWEEN 0 AND 120);
--> statement-breakpoint
-- Lead nurturing sequences (blueprint section 15). Steps send through the outbox, which checks consent at send time.
CREATE TABLE IF NOT EXISTS "nurture_sequences" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "name" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "nurture_steps" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "sequence_id" integer NOT NULL REFERENCES "nurture_sequences"("id") ON DELETE CASCADE,
  "position" integer NOT NULL,
  "delay_days" integer NOT NULL,
  "subject" text NOT NULL,
  "body" text NOT NULL,
  CONSTRAINT "nurture_steps_delay_check" CHECK ("delay_days" BETWEEN 0 AND 365),
  CONSTRAINT "nurture_steps_position_check" CHECK ("position" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "nurture_steps_key" ON "nurture_steps" ("sequence_id", "position");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "nurture_enrollments" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "sequence_id" integer NOT NULL REFERENCES "nurture_sequences"("id") ON DELETE CASCADE,
  "contact_id" integer NOT NULL REFERENCES "contacts"("id"),
  "next_step" integer NOT NULL DEFAULT 0,
  "next_due_at" timestamp with time zone,
  "status" text NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "nurture_enrollments_status_check" CHECK ("status" IN ('active', 'completed', 'stopped'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "nurture_enrollments_key" ON "nurture_enrollments" ("sequence_id", "contact_id");
