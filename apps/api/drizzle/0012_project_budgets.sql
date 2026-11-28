CREATE TABLE IF NOT EXISTS "project_budgets" (
  "id" serial PRIMARY KEY,
  "project_id" integer NOT NULL REFERENCES "projects"("id"),
  "category" text NOT NULL CHECK ("category" IN ('software', 'hosting', 'contractors', 'travel', 'office', 'marketing', 'bank_fees', 'other')),
  "amount_minor" bigint NOT NULL CHECK ("amount_minor" >= 0),
  "updated_by" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_budgets_project_category_key" ON "project_budgets" ("project_id", "category");
