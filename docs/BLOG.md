# Blog: articles, categories and authors

Blueprint section 13: blog management, article categories, author management, draft and publishing workflows,
content scheduling. Section 14 (SEO): article pages carry their own title, description and structured data, and every
live article is in the sitemap.

## Lifecycle

- **Draft.** Saved freely. Not visible to visitors.
- **Scheduled.** Publish with a future time. Visitors see it automatically once that time passes. No worker is needed.
- **Published.** Live now. Publishing needs a fresh 2FA code (the same step-up check as the CMS).
- **Archived.** Removed from the site and kept in the database. Restore returns it to draft.

Any edit to a published or scheduled article returns it to draft, so a live article never changes without a new publish
and a 2FA code. Publishing refuses an article with no content, and refuses a time in the past.

## Where things live

| Concern | File |
|---|---|
| Migration | apps/api/drizzle/0032_blog.sql (journal entry 0032_blog) |
| Tables | apps/api/src/db/schema.ts (blogAuthors, blogCategories, blogArticles) |
| Rules (validation, lifecycle, reading time, slugs) | apps/api/src/blog/blog.rules.ts |
| Service (transactions, audit rows, tenant scoping) | apps/api/src/blog/blog.service.ts |
| Admin API under /v1/admin/blog | apps/api/src/blog/blog.admin.controller.ts |
| Public API under /v1/blog | apps/api/src/blog/blog.public.controller.ts |
| Public pages | apps/web/src/app/blog/page.tsx, apps/web/src/app/blog/[slug]/page.tsx |
| Body renderer (plain text only) | apps/web/src/components/blog/BlogBody.tsx |
| Public data layer and helpers | apps/web/src/lib/blog.ts |
| Admin editor | apps/web/src/app/admin/dashboard/blog/page.tsx |
| Sitemap and admin page finder | apps/web/src/app/sitemap.ts, apps/web/src/lib/palette.ts |

## Body

An article body is an ordered list of blocks: heading (level 2 or 3), paragraph, list (bulleted or numbered), quote
(with optional source), image (path on this site or https, with a required description and optional caption), and
divider. Every value is plain text and is rendered as text. Links and raw markup are not part of the body.

## Tenancy and audit

Every table carries a tenant id, and every query is filtered by it. Each write runs in a transaction together with its
audit row, so a change and its record succeed or fail together.
