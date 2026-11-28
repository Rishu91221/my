-- UTM capture on leads (blueprint section 5). Nullable: older leads and direct visits have no campaign.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "utm_source" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "utm_medium" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "utm_campaign" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "utm_term" text;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "utm_content" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_utm_campaign_idx" ON "leads" ("utm_campaign");
