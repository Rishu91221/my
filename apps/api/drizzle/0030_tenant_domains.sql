-- Public hostnames map to tenants (blueprint sections 22, 28, 29). Public content is read by host, never by a default.
-- No rows are seeded here. Insert each live hostname before deploying, or the public site returns no content:
--   INSERT INTO "tenant_domains" ("host", "tenant_id") VALUES ('www.example.com', 'default');
CREATE TABLE IF NOT EXISTS "tenant_domains" (
  "host" text PRIMARY KEY,
  "tenant_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tenant_domains_host_format" CHECK ("host" = lower("host") AND "host" ~ '^[a-z0-9.-]{1,253}$')
);
