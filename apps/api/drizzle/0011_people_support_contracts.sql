CREATE TABLE IF NOT EXISTS "performance_reviews" (
  "id" serial PRIMARY KEY,
  "employee_id" integer NOT NULL REFERENCES "employees"("id"),
  "period" text NOT NULL,
  "rating" integer NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "strengths" text,
  "growth_areas" text,
  "reviewer" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "performance_reviews_employee_period_key" ON "performance_reviews" ("employee_id", "period");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "maintenance_contracts" (
  "id" serial PRIMARY KEY,
  "contact_id" integer NOT NULL REFERENCES "contacts"("id"),
  "project_id" integer REFERENCES "projects"("id"),
  "name" text NOT NULL,
  "tier" text NOT NULL CHECK ("tier" IN ('basic', 'standard', 'premium')),
  "start_date" text NOT NULL,
  "end_date" text NOT NULL,
  "monthly_fee_minor" bigint NOT NULL CHECK ("monthly_fee_minor" >= 0),
  "hours_per_month" integer NOT NULL CHECK ("hours_per_month" >= 0),
  "status" text NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'cancelled')),
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
