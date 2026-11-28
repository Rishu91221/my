-- Blog: authors, categories and articles (blueprint section 13). Tenant-scoped (blueprint sections 22, 28, 29).
-- Status values are listed in src/blog/blog.rules.ts (ARTICLE_STATUSES). Change both together.
CREATE TABLE IF NOT EXISTS "blog_authors" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "role" text,
  "bio" text,
  "avatar_url" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "blog_authors_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "blog_authors_tenant_slug_key" ON "blog_authors" ("tenant_id", "slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "blog_categories" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "description" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "blog_categories_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "blog_categories_tenant_slug_key" ON "blog_categories" ("tenant_id", "slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "blog_articles" (
  "tenant_id" text NOT NULL DEFAULT 'default',
  "id" serial PRIMARY KEY,
  "title" text NOT NULL,
  "slug" text NOT NULL,
  "excerpt" text,
  "category_id" integer REFERENCES "blog_categories"("id"),
  "author_id" integer NOT NULL REFERENCES "blog_authors"("id"),
  "cover_image" text,
  "meta_title" text,
  "meta_description" text,
  "body" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'draft',
  "published_at" timestamp with time zone,
  "created_by" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "blog_articles_status_check" CHECK ("status" IN ('draft', 'scheduled', 'published', 'archived')),
  CONSTRAINT "blog_articles_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT "blog_articles_live_needs_time" CHECK ("status" IN ('draft', 'archived') OR "published_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "blog_articles_tenant_slug_key" ON "blog_articles" ("tenant_id", "slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blog_articles_public_idx" ON "blog_articles" ("tenant_id", "status", "published_at");
