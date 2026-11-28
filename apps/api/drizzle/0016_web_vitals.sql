CREATE TABLE IF NOT EXISTS "web_vitals" (
  "id" bigserial PRIMARY KEY,
  "metric" text NOT NULL CHECK ("metric" IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')),
  "value" double precision NOT NULL CHECK ("value" >= 0),
  "rating" text NOT NULL CHECK ("rating" IN ('good', 'needs-improvement', 'poor')),
  "path" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_vitals_metric_created_idx" ON "web_vitals" ("metric", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_vitals_created_idx" ON "web_vitals" ("created_at");
