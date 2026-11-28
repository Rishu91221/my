-- Content suite (blueprint section 13): media library, video records, reusable content blocks, case studies and
-- portfolio records. Tenant-scoped (blueprint sections 22, 28, 29). Status values are listed in case-studies/case-study.rules.ts.
CREATE TABLE IF NOT EXISTS "media_assets" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "url" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "sha256" text NOT NULL,
  "alt" text NOT NULL DEFAULT '',
  "title" text,
  "folder" text NOT NULL DEFAULT 'general',
  "decorative" boolean NOT NULL DEFAULT false,
  "created_by" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "media_assets_folder_format" CHECK ("folder" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_assets_folder_idx" ON "media_assets" ("tenant_id", "folder");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "videos" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "title" text NOT NULL,
  "provider" text NOT NULL,
  "provider_id" text,
  "file_url" text,
  "poster_url" text,
  "caption" text,
  "transcript" text,
  "duration_seconds" integer,
  "created_by" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "videos_provider_check" CHECK ("provider" IN ('youtube', 'vimeo', 'file')),
  CONSTRAINT "videos_source_check" CHECK (
    ("provider" = 'file' AND "file_url" IS NOT NULL)
    OR ("provider" IN ('youtube', 'vimeo') AND "provider_id" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reusable_blocks" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "name" text NOT NULL,
  "description" text,
  "blocks" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "case_studies" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "client_name" text,
  "industry" text,
  "summary" text NOT NULL,
  "challenge" text,
  "approach" text,
  "outcome" text,
  "metrics" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "technologies" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "services" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "hero_url" text,
  "gallery" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "video_id" integer REFERENCES "videos"("id") ON DELETE SET NULL,
  "featured" boolean NOT NULL DEFAULT false,
  "sort_order" integer NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'draft',
  "published_at" timestamp with time zone,
  "created_by" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "case_studies_status_check" CHECK ("status" IN ('draft', 'published', 'archived')),
  CONSTRAINT "case_studies_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT "case_studies_published_needs_time" CHECK ("status" <> 'published' OR "published_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "case_studies_tenant_slug_key" ON "case_studies" ("tenant_id", "slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "case_studies_public_idx" ON "case_studies" ("tenant_id", "status", "featured", "sort_order");
