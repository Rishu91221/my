-- Content is unique per tenant, not per key alone (blueprint sections 22, 28, 29).
ALTER TABLE "content_entries" DROP CONSTRAINT IF EXISTS "content_entries_pkey";
--> statement-breakpoint
ALTER TABLE "content_entries" ADD CONSTRAINT "content_entries_pkey" PRIMARY KEY ("tenant_id", "key");
