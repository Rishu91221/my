-- CMS documents: pages and site settings (blueprint section 13). Tenant-scoped (sections 22, 28, 29).
-- Locales are listed here as they are in SUPPORTED_LOCALES (content/locale.rules.ts). Change both together.
CREATE TABLE IF NOT EXISTS "cms_documents" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "kind" text NOT NULL,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "archived_at" timestamp with time zone,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "cms_documents_kind_check" CHECK ("kind" IN ('page', 'site')),
  CONSTRAINT "cms_documents_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_documents_tenant_slug_key" ON "cms_documents" ("tenant_id", "kind", "slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_document_revisions" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "document_id" integer NOT NULL REFERENCES "cms_documents"("id"),
  "locale" text NOT NULL,
  "revision_no" integer NOT NULL,
  "document" jsonb NOT NULL,
  "status" text NOT NULL,
  "scheduled_at" timestamp with time zone,
  "authored_by" text NOT NULL,
  "published_by" text,
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "cms_document_revisions_locale_check" CHECK ("locale" IN ('en', 'es', 'fr', 'de')),
  CONSTRAINT "cms_document_revisions_status_check" CHECK ("status" IN ('draft', 'scheduled', 'published', 'superseded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cms_document_revisions_key" ON "cms_document_revisions" ("tenant_id", "document_id", "locale", "revision_no");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cms_document_revisions_due_idx" ON "cms_document_revisions" ("status", "scheduled_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cms_document_live" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "document_id" integer NOT NULL REFERENCES "cms_documents"("id"),
  "locale" text NOT NULL,
  "revision_id" integer NOT NULL REFERENCES "cms_document_revisions"("id"),
  "document" jsonb NOT NULL,
  "published_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("tenant_id", "document_id", "locale"),
  CONSTRAINT "cms_document_live_locale_check" CHECK ("locale" IN ('en', 'es', 'fr', 'de'))
);
