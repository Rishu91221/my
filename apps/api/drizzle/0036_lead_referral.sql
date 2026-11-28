-- Referral code on leads (blueprint section 15). Nullable: most leads have no referrer.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "referral_code" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_referral_code_idx" ON "leads" ("referral_code");
