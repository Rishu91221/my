-- Renewal reminder sent for a billing period. A reminder is sent once per period end (blueprint section 7).
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "reminder_sent_for" text;
