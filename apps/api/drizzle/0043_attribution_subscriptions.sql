-- Link a lead to its contact at conversion, so revenue can be attributed to the lead's source (blueprint section 15).
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "contact_id" integer REFERENCES "contacts"("id");
--> statement-breakpoint
-- Recurring subscriptions (blueprint section 7). A recorded renewal extends current_period_end and fires renewal.signed.
CREATE TABLE IF NOT EXISTS "subscriptions" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "contact_id" integer NOT NULL REFERENCES "contacts"("id"),
  "plan_name" text NOT NULL,
  "amount_minor" bigint NOT NULL,
  "interval" text NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "current_period_end" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "subscriptions_interval_check" CHECK ("interval" IN ('month', 'year')),
  CONSTRAINT "subscriptions_status_check" CHECK ("status" IN ('active', 'cancelled')),
  CONSTRAINT "subscriptions_amount_check" CHECK ("amount_minor" >= 0)
);
