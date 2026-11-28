-- Working schedule per tenant and late arrival (blueprint section 10). One row per tenant.
CREATE TABLE IF NOT EXISTS "work_schedules" (
  "tenant_id" text PRIMARY KEY NOT NULL DEFAULT 'default',
  "time_zone" text NOT NULL DEFAULT 'UTC',
  "start_minute" integer NOT NULL DEFAULT 540,
  "grace_minutes" integer NOT NULL DEFAULT 10,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "work_schedules_start_check" CHECK ("start_minute" BETWEEN 0 AND 1439),
  CONSTRAINT "work_schedules_grace_check" CHECK ("grace_minutes" BETWEEN 0 AND 120)
);
