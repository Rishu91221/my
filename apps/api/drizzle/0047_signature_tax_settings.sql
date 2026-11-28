ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "signature_name" text;
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "signature_ip" text;
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "signature_hash" text;
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "signature_at" timestamp with time zone;

CREATE TABLE IF NOT EXISTS "tax_settings" (
  "tenant_id" text PRIMARY KEY NOT NULL DEFAULT 'default',
  "tax_name" text NOT NULL DEFAULT 'GST',
  "default_tax_bp" integer NOT NULL DEFAULT 1800,
  "gstin" text,
  "legal_name" text,
  "address" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tax_settings_tax_name_check" CHECK ("tax_name" <> ''),
  CONSTRAINT "tax_settings_tax_bp_check" CHECK ("default_tax_bp" >= 0 AND "default_tax_bp" <= 100000)
);
