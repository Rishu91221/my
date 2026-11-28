-- Storage quota per tenant, set by an admin (blueprint section 19). Absent row = use DOCUMENT_QUOTA_BYTES.
CREATE TABLE IF NOT EXISTS "storage_quotas" (
  "tenant_id" text PRIMARY KEY NOT NULL DEFAULT 'default',
  "quota_bytes" bigint NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "storage_quotas_positive_check" CHECK ("quota_bytes" > 0)
);
