-- Contact email hashes are unique per tenant, not across the whole table (blueprint sections 22, 28, 29).
-- Existing rows all sit in the 'default' tenant, so the new index cannot fail unless duplicates already existed.
ALTER TABLE "contacts" DROP CONSTRAINT IF EXISTS "contacts_email_hash_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contacts_tenant_email_hash_key" ON "contacts" ("tenant_id", "email_hash");
