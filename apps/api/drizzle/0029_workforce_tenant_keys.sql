-- Department names and employee emails are unique per tenant, not across the whole table (blueprint sections 22, 28, 29).
-- Existing rows all sit in the 'default' tenant, so the new indexes cannot fail on current data unless duplicates already existed.
ALTER TABLE "departments" DROP CONSTRAINT IF EXISTS "departments_name_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "departments_tenant_name_key" ON "departments" ("tenant_id", "name");
--> statement-breakpoint
ALTER TABLE "employees" DROP CONSTRAINT IF EXISTS "employees_email_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "employees_tenant_email_key" ON "employees" ("tenant_id", "email");
