# Nova Horizon: architecture and blueprint status

## Stack (decided)

| Layer | Choice | Where it runs |
|---|---|---|
| Web frontend | Next.js 14, React, TypeScript, Tailwind | Render (`apps/web`) |
| API | NestJS, TypeScript, versioned under `/v1` | Render (`apps/api`) |
| Database | PostgreSQL 16 via Neon, Drizzle ORM | Neon |
| Object storage | Cloudflare R2 (S3-compatible) | Cloudflare |
| Source and CI | GitHub, GitHub Actions (`.github/workflows/ci.yml`) | GitHub |
| Bot protection | Cloudflare Turnstile | Cloudflare |
| Alerts | Telegram bot | Telegram |

Still to add by the blueprint: Redis, background workers, Docker, the Motion animation library, Vitest and Playwright tests, and monitoring.

## Layout

```
apps/web      Next.js site (public pages, admin pages still on the old auth, see gaps)
apps/api      NestJS API: /v1/health, /v1/content/:key, /v1/leads
apps/api/src/db/schema.ts   Postgres tables (drizzle/ holds the generated SQL migration)
render.yaml   Render services for api and web
```

## Blueprint status (sections 1 to 31)

Status key: **Done** means working and tested. **Partial** means some of it exists. **Not started** means no code yet.

| # | Section | Status | Notes |
|---|---|---|---|
| 1 | Brand and design system | Partial | Tokens, dark and light themes, components exist. No documented design system, logo or favicon guide yet. |
| 2 | Public website | Partial | Most pages exist. `/preview` is the new home prototype and is not yet the live homepage. |
| 3 | Service catalogue | Partial | Current catalogue is a subset of the blueprint's ~40 services. |
| 4 | Industry solutions | Partial | Industry pages exist. |
| 5 | Acquisition engine | Partial | Contact form, estimator and audit tools exist. Lead scoring, routing and follow-ups not started. |
| 6 | CRM | Partial | API done and tested: companies, contacts with duplicate detection, deals with stages and forecast, activities and tasks with due dates, lead assignment and conversion. Admin screens not yet. |
| 7 | Sales and commercial | Partial | API: quotes with integer-paise totals, discount approval by a second admin above 10%, send, accept or reject, invoices, payments, refunds, void, revenue report, plus quote and invoice lists and expenses with profitability. Admin screen at `/admin/dashboard/sales`. Missing: PDF export, proposal templates, e-signature, recurring subscriptions, tax settings screen, milestone-based pricing. | |
| 8 | Client portal | Partial | API: client login with rate limits and 2FA on account creation, quotes, invoices, projects, milestone approval, deliverable decisions, messages, and now client support tickets, task visibility and password change (ends other portal sessions). Portal screens at `/portal`. Missing: company profiles, several people per client, notifications, meeting schedules, reports. | |
| 9 | Project management | Partial | API: projects from accepted quotes, milestones, versioned deliverables. Now: task board with status, priority, assignee, due dates, subtasks, dependencies (loops refused, done blocked until dependencies are done), milestone links, time logged against tasks through the workforce rules, progress and overdue counts. Screens at `/admin/dashboard/projects`. Gantt timeline screen at `/admin/dashboard/projects/<id>/timeline` (bars, milestone diamonds, today line, schedule warnings, unscheduled list) and month calendar at `/admin/dashboard/projects/<id>/calendar`, both linked from the board. Missing: budgets and expenses per project, change requests, risk register, completion reports, archiving. | |
| 10 | Team and workforce | Partial | Departments, employee lifecycle (onboarding, active, offboarded), leave with overlap checks and approval, time logging capped at 24 h a day, weekly utilisation that accounts for approved leave, announcements with pinning. Admin screen at `/admin/dashboard/team`. Missing: attendance, performance reviews, skill search, offboarding checklist, employee self-service. |
| 11 | Executive dashboards | Partial | One overview at `/admin/dashboard/analytics` covers revenue, receivables aging, pipeline and forecast, lead funnel, support SLA, team hours, and CSV exports. Missing: customisable layouts, alerts, strategic objectives. |
| 12 | Support | Partial | Tickets with SLA deadlines, staff notes and replies, status, assignment and priority, escalation of overdue tickets (run from the screen, no background worker yet), single-use customer survey at `/survey/<token>`, knowledge base with public read. Admin screen at `/admin/dashboard/support`. Missing: customer ticket portal, breach notifications, AI assistant, maintenance contracts. |
| 13 | CMS | Partial | Content read and write through the API with 2FA step-up and audit. Image uploads to R2 with content checks. Nine content keys. Drafts, revision history and page builder not yet. |
| 14 | SEO | Partial | Sitemap, robots, structured data exist. |
| 15 | Marketing automation | Partial | Session 5. Campaigns with audience rules and utm tracking links (https only, existing utm tags replaced). Append-only consent log per channel: a withdrawal beats an earlier grant, and transactional consent never allows marketing. Recipient list returns ids and counts only. Session 6: send-time consent check in the outbox, signed one-click unsubscribe endpoint. Missing: a real email provider, scheduled campaigns, landing page builder, referral and attribution reports. |
| 16 | AI | Partial | Session 5. Provider-agnostic service with no provider configured by default. Low-risk kinds run at once. Sensitive kinds (refunds, price changes, sending email, deleting, publishing) need a second admin, who cannot be the requester. Unknown kinds count as sensitive. Prompts are redacted for email, card and phone numbers before storage. Monthly budget defaults to zero, so nothing runs until AI_MONTHLY_BUDGET_MICROS is set. Missing: a real provider, summaries, proposal drafting UI, RAG knowledge search, usage dashboard. |
| 17 | Workflow engine | Partial | Session 5. Ten triggers, conditions with eight operators (shared with segments), notify, create_task and send_email actions. Definitions are validated. Each event starts a workflow once (idempotency key). Steps run in order with exponential backoff (1 to 60 minutes) and five attempts, and completed steps are never re-run. Task and email actions go to a transactional outbox. Session 6: worker runs due steps and outbox delivery every minute (WORKER_ENABLED=true), outbox consumer delivers tasks and email with retries, quote acceptance and project creation emit events. Missing: ticket events, visual builder UI, set_field. |
| 18 | Communication | Partial | Telegram alerts only. |
| 19 | Documents and files | Partial | Image upload to R2 with byte-level type checks. Document, video and versioning not yet. |
| 20 | Analytics | Partial | Read-only aggregates from sales, CRM, projects, support and workforce, with CSV export of four reports. Missing: website traffic and SEO analytics, custom report builder, date comparisons, scheduled exports. |
| 21 | Integrations | Partial | Telegram, Turnstile, R2. |
| 22 | Security | Partial | Admin 2FA, PBKDF2, server-side sessions with immediate revocation, step-up 2FA on sensitive writes, encrypted leads, DB-backed rate limits, CSP without inline-script nonces. Now: each admin sees their own device list (device, IP, last active), can end one session, and can sign out all others with a 2FA code. Last-seen is updated at most every five minutes. Audit viewer at `/admin/dashboard/security` with search, date range, paging and CSV export. Missing: nonce-based CSP, IP allow-list for admin, before and after values on content audit events. | |
| 23 | Infrastructure | Partial | Postgres, Render config, CI. Missing: Redis, Docker, workers, monitoring. |
| 24 | QA | Partial | Type-check and build in CI. Missing: unit, API and end-to-end tests. |
| 25 | UX standards | Partial | Several patterns exist. Command palette and configurator are in `/preview`. |
| 26 | Legal | Partial | Legal pages exist. |
| 27 | Customer lifecycle | Partial | Session 5. Twelve stages from discover to grow. Manual moves go forward one step, and backward moves need a reason. Business events move a subject forward only. Full history is kept per record, and the row is locked during moves. Session 6: quote acceptance and project creation advance the contact. Missing: ticket and quote-sent events, and a customer journey screen. |
| 28 | Architecture | Partial | Modular API, versioned routes, Postgres. Multi-tenancy not started. |
| 29 | Core data | Partial | 21 tables: users, sessions, content, leads, CRM, sales, client accounts, projects. Still missing: HR, support, marketing, documents and analytics entities. |
| 30 | Performance | Not measured | Targets defined, no telemetry yet. |
| 31 | Roadmap | Phase 01 in progress | |

## Session 3: support, workforce and analytics (not yet run against Postgres)

Added: migration `0003_support_workforce.sql` (registered in the journal), modules `support`, `workforce` and `analytics` in the API, and the screens `support`, `team`, `analytics` and the public `/survey/[token]` page under the web app.

Checked here: the pure rules (SLA, date and utilisation maths, CSV escaping, aging buckets) pass 15 assertions in `apps/api/scripts/unit-pure.cjs`. The new TypeScript and TSX files parse, and the pure modules pass a strict type-check. The environment had no network, so the Nest and Next builds, the database migration and the browser flows were **not** run. Run `npm ci`, `npm run build` in both apps, `npm run db:migrate`, then `node scripts/unit-pure.cjs`, before deploying.

Known limits: escalation runs when staff press the button and needs a scheduled worker. Attendance and leave accrual are not implemented. Leave is counted in calendar days, not working days.

## Session 4: sales, client portal, project operations, security (not yet run against Postgres)

Added: migration `0004_projects_finance_security.sql` (registered in the journal). API modules `project-ops`, `finance`, `security`, plus additions to `portal` (client tickets, tasks, password change), `support` (client-facing methods), `auth` (session device details) and the admin guard (last-seen throttle). Web: sales, projects, security and portal screens, a rewritten middleware that guards both the admin dashboard and the portal, and a shared portal API client.

Checked here: 24 pure-rule assertions in `apps/api/scripts/unit-pure.cjs` pass (tasks, dependency cycles, profitability, expense limits, session throttling, device labels, audit search). All new TypeScript and TSX files parse, and the pure modules pass strict type-checking. Not run: the Nest and Next builds, the migration, and any browser flow. Run those before deploying, as listed in Session 3.

Known limits: the client portal has no separate tests for isolation beyond the existing 79-check script. Sales has no e-signature or PDF output. The project Gantt, budget and risk features are not built.

## Verified so far (local)

- Admin users: create, rename, password change and 2FA reset all require a 2FA step-up, are audited, and revoke that admin's sessions where relevant (17 checks).
- Image uploads: wrong type, disguised SVG and oversize files are refused. Storage configuration missing returns 503. Real R2 writes are not tested here.
- Import script: copies D1 exports into Postgres and skips rows already present, so re-running is safe.
- Browser check: six pages load with no Content-Security-Policy violations.


Admin flow (18 checks, run against Postgres 16): 2FA setup, refusal of a second setup, wrong and correct passwords, cookie flags (httpOnly, SameSite=Strict), session required for admin routes, step-up code required for content saves, backup codes single-use, audit trail of logins, failed logins, and content updates, and logout via POST with immediate revocation of the old token. Also verified through the website's own proxy: login, dashboard access with a session, redirect without one, and redirect after logout.

- API type-check and build pass.
- Web type-check and production build pass.
- API starts and validates configuration at boot.
- `/v1/health` and `/v1/health/db` work against Postgres 16.
- `/v1/content/:key` returns rows written to Postgres. Unknown keys return 404.
- Enquiry endpoint validates input and enforces a database-backed rate limit (5 per 15 minutes per IP).
- Encrypted lead fields decrypt correctly, and encryption is compatible with data encrypted by the old Cloudflare code.
- The web homepage shows content from Postgres, and `/api/v1/*` is proxied to the API.

Not verified: the Turnstile bot check (the sandbox cannot reach Cloudflare), and the production deployment on Render and Neon.

## CRM, sales and client portal (tested end to end)

`apps/api/scripts/e2e-crm-sales-portal.cjs` runs 79 checks against a running API and Postgres 16. Run it with `API_DIR=<apps/api> NODE_PATH=<apps/api>/node_modules node scripts/e2e-crm-sales-portal.cjs` on a freshly reset database with an admin account `rishabh`. It covers duplicate contacts, deal stages, tasks, lead conversion, discount approval by a second admin, quote acceptance, invoices, partial and full payments, refunds, void rules, revenue, project approvals, and isolation between two clients.

Two bugs were found and fixed by this run: quote creation read the new quote outside its transaction (fixed by reading after commit), and the test expectations for totals and refunds had arithmetic slips.

## Known gaps before go-live

1. **Real service checks** that cannot run in this sandbox: Turnstile (needs Cloudflare), R2 uploads (needs bucket keys), Render and Neon deployment, and the D1 export itself (needs your Cloudflare login).
2. **CSP uses `unsafe-inline` for scripts.** Moving to per-request nonces is a later hardening step.
3. **Transitional helper** `readContentRow` in `apps/web/src/lib/cms.ts` keeps eight public pages working. Convert those pages to `readContent` and delete the helper.
4. **Admin sessions are not listed per device.** Users can log out everywhere only through an admin action, not from their own screen.
5. **Audit detail**: each change is logged, but the before and after values are not stored. There is no admin screen for the audit log yet.
6. **Old Cloudflare config** in `apps/web/README.md` and the root README still needs cleaning up. The app's package files no longer depend on Cloudflare.

## Next steps (in order)

1. Build admin screens for CRM, sales and projects, and the client portal screens in the web app. CRM screen is written at `/admin/dashboard/crm` (pipeline board with stage moves and forecast, lead inbox with assign, status and convert, follow-ups due). It adds `GET /v1/admin/crm/opportunities`. Not yet run in a browser or against Postgres. Still to build: sales, projects and portal screens.
2. Convert the eight public pages to `readContent`, then delete `readContentRow`.
3. Add an admin screen for the audit log, and store before and after values on content changes.
4. Add per-device session listing and "sign out everywhere".
5. Nonce-based CSP.
6. Deploy `nova-api` and `nova-web` on Render, run the D1 import, then run the Turnstile and R2 checks on the live services.
7. Begin Phase 02 (services, portfolio, SEO) and Phase 03 (CRM), following the blueprint roadmap.

## Session 5: marketing, AI, workflows and customer lifecycle (not yet run against Postgres or a browser)

Added: migration `0005_phase02_automation.sql` (registered in the journal) with tables lifecycle_records, workflows, workflow_runs, notifications, outbox, campaigns, consents and ai_requests. API modules `lifecycle`, `workflows`, `marketing` and `ai`, plus shared `common/conditions.ts`. Each area has a pure rules file, so the logic can be tested without a database.

Checked here: 26 pure-rule checks in `apps/api/scripts/unit-phase2.cjs` pass, including retry, backoff, idempotency, consent history, four-eyes approval and redaction. The 24 checks in `unit-pure.cjs` still pass. A type check of the new files found no errors in the logic. The only errors reported come from missing Drizzle and Node type packages in this sandbox. Not run: npm ci, the Nest build, the migration against Postgres, the endpoints, and the browser.

Known gaps to close before deploying: (1) the new admin write routes need the same 2FA step-up the other sensitive writes use; this is not wired yet. (2) Nothing calls the workflow processor or the lifecycle event hook yet, so a background worker and the hooks in CRM, sales and projects are still to build. (3) The outbox has no consumer, so create_task and send_email rows wait there. (4) The public unsubscribe link is not built. (5) The consents table's foreign key is in the SQL migration only, so drizzle-kit generate may report a difference for it.

## Session 6: closing the gaps from session 5 (not yet run against Postgres or a browser)

- Step-up 2FA now guards every new admin write: workflow create and enable, campaign create, consent record, AI decision, and lifecycle moves.
- Outbox consumer (`outbox/outbox.service.ts`). Create-task rows insert a project task. Email rows are checked against marketing consent at send time, then sent through an email provider seam. The provider is unconfigured by default, so sends fail, retry up to five times, then stop. Suppressed rows keep the reason.
- Worker (`worker/worker.service.ts`). Runs workflow steps and outbox delivery every minute when WORKER_ENABLED=true. Runs in the API process for now. Moving it to its own Render service is a deploy change.
- Events. Accepting a quote advances the contact and starts quote.accepted workflows. Creating a project advances the contact and starts project.created workflows. Lifecycle events create a record if none exists, so no event is lost.
- Public one-click unsubscribe at `/v1/public/marketing/unsubscribe`. The token is an HMAC of contact and channel, keyed with AES_SECRET_KEY, and is checked in constant time. `unsubscribeLink()` builds the link for emails.
- consents.contact_id now has a Drizzle foreign key to match the migration. Migration 0005 was revised in place because it has never been run, so there is no 0006.

Checks: 28 pure-rule checks in `unit-phase2.cjs` pass (including token and link checks), plus the 24 in `unit-pure.cjs`. The type check is clean apart from errors caused by the missing Drizzle and Zod packages.

Still open: a real email provider; a visible unsubscribe link inside each marketing email body (the helper exists, but the outbox does not insert it yet); ticket events; the workflow builder UI; and running all of this against Postgres. Run `npm ci`, the build, `npm run db:migrate`, and both scripts before deploying.

## Session 7: audit and the next four gaps (not yet run against Postgres or a browser)

### Audit of source code against the blueprint

Status across sections 1 to 31: 0 Done, 29 Partial, 1 Not measured (section 30 performance), 1 phase in progress (section 31 roadmap). No section has zero code any more. The API has 24 modules and about 7,000 lines of TypeScript. The web app has 53 pages. Automated tests: three scripts (unit-pure with 24 checks, unit-phase2 with 28, unit-phase3 with 15, plus one end-to-end script with 79 checks). CI runs typecheck and build only, so none of the scripts run in CI. Automated test coverage is therefore the biggest gap in section 24.

### What this session added

- Section 13, CMS: draft revisions with full data snapshots, scheduling up to 365 days ahead, publish that supersedes the previous live revision, copy-to-draft as the way to restore an old version, and a worker step that publishes due schedules. Publish audits the changed top-level keys. Migration 0006.
- Section 9, project governance: risk register scored 1 to 5 by likelihood and impact (levels low, medium, high, critical), change requests with four-eyes approval and an apply step, and a completion report (percent complete from tasks, open risks by level, approved budget impact).
- Section 10, team: offboarding checklist that must be complete before an employee is marked offboarded. Attendance clock in and out that must alternate, with daily totals and a 16-hour cap per session. The older offboarding route in the workforce module still bypasses the checklist, so it should be retired.
- Section 22, security: admin IP allow-list via ADMIN_IP_ALLOWLIST (IPv4 and IPv6 CIDR, mapped IPv4 handled, fails closed on malformed input, off when empty). It guards the admin routes only, not the login route.

Checks: 15 new pure-rule checks in unit-phase3.cjs pass, and the earlier 28 and 24 still pass. A type check of the new files reports no property or argument errors. The remaining messages come from missing packages in the sandbox.

### Still open after this session

Section 24 test automation (wire the scripts into CI, add integration tests). Section 9 timeline, Gantt and budget views. Section 13 page builder, preview mode and multi-language content. Section 22 nonce-based CSP and the login route allow-list. Section 10 performance reviews and skill search. Run every migration (0000 to 0006) and every script against Postgres before deploying.

CI now runs the three pure-rule scripts in the api job (section 24). The end-to-end script still needs a live Postgres and is not in CI yet.

## Session 9: documents and sales follow-ups (not yet run against Postgres or a browser)

- Section 19, documents: documents with versions, each version stored under an R2 key with its SHA-256 checksum and MIME type. Uploads are limited to an allow-list of types and to 50 MB. Versions go draft, in review, approved or rejected. Approval is four-eyes. Retention (1 year, 3 years, 7 years, or permanent) and legal hold both block deletion, and deletion is a soft delete. Clients see only their own approved, client-visible documents. Migration 0007.
- Section 5, follow-ups: follow-ups tied to a contact, with an owner, due date and note. Owners get a notification inside the lead time, once per due date. Snoozing re-arms the reminder. The worker runs the reminder check every minute.

Checks: 10 new pure-rule checks in unit-phase4.cjs. All 57 pure-rule checks across the four scripts pass. The check that caught a bug this round: a permanent document could have been deleted once its legal hold was cleared. That is fixed.

Still open in these areas: client-side document download (the uploads service presigns R2 links), the review screen, and a follow-up screen in the admin UI.

## Session 10: reports, offboarding gate, SLA notifications (not yet run against Postgres or a browser)

- Section 20, reports: saved report definitions for leads created, tickets opened and tickets resolved. Each definition has a name, a date range (up to two years, daily grouping up to one year), day or month grouping, and an optional comparison with the equal-length period before. Grouping is done in Postgres. Migration 0008.
- Section 10, offboarding: the workforce status change now requires the six-item checklist to be complete. The old route can no longer skip it.
- Section 12, support: escalating a breached ticket creates a notification for the assignee, or for the support queue if unassigned.

Checks: 6 new rule checks in unit-phase5.cjs. All 63 pure-rule checks across the five scripts pass.

Still open: the report screen in the admin UI, client company profiles and multi-user client accounts (section 8), nonce-based CSP and login allow-list (section 22), and the page builder and multi-language content (section 13).

## Session 11: type fix, login allow-list, nonce CSP (not yet run in a browser or against Postgres)

- Workforce utilisation: the time-log map now has explicit key and value types, which fixes the one type error the check reported.
- Section 22: ADMIN_IP_ALLOWLIST now also guards POST /v1/auth/login, so the allow-list covers login as well as admin routes.
- Section 22: the CSP moved out of next.config.js into middleware. Each request gets its own nonce, script-src uses the nonce with strict-dynamic, and 'unsafe-inline' is removed from scripts. Styles keep 'unsafe-inline' because the framework emits them. The middleware now runs on every page, not only the admin and portal areas. The JSON-LD blocks don't execute, so they need no nonce.

To verify in a browser: open a public page and an admin page, check the console for CSP violations, and confirm the Next.js scripts run. If a framework script is blocked, the fix is to pass the x-nonce header to that script.

## Session 12: client roles, end-to-end in CI (not yet run in CI)

- Section 8, client roles: each client login is an owner, member or viewer (migration 0009). Existing accounts become owners, which keeps today's access. Owners can accept or reject quotes, approve milestones and deliverables, and message. Members can approve and message. Viewers can only look. The guard reads the role from the database on each request, so a change takes effect at once. Admins set roles at POST /v1/admin/client-accounts/:id/role with a 2FA code.
- Section 24, testing: the CI now has an api-e2e job. It starts Postgres 16, applies every migration to an empty database, starts the API, and runs the end-to-end script. The database module now accepts DATABASE_SSL=false for that local database. Production keeps TLS verification on.
- The pure-rule checks in CI include unit-phase6 (4 checks), so 67 pure-rule checks run in total.

Still open: the admin screens (CRM, sales, projects, client portal, reports), the page builder, and replacing the live homepage with /preview.

## Session 13: retired transitional helper, marketing unsubscribe footer (not compiled or run)

- Known gap 3 closed: the eight public pages (team, services, work, work/testimonials, pricing, faq) now call `readContent<any>` directly. `readContentRow` is deleted from `apps/web/src/lib/cms.ts`.
- Section 15: marketing emails now get an unsubscribe footer built from `API_PUBLIC_URL` (new optional https setting in `config.ts` and `.env.example`). Without a valid https base the outbox returns an error, not a send, so the row retries once the setting is fixed. The footer rule is `marketingBodyWithFooter` in `marketing.rules.ts`, with a check in `unit-phase2.cjs` (29 checks pass).

Not compiled or run in this session. Run `npm run typecheck` in `apps/api` and `npx tsc --noEmit` in `apps/web` before deploying.

## Session 14: four large partial areas, backend slices (not compiled or run against Postgres)

Finished in this session, with the UI still to build:

- **Section 19, documents.** `GET /v1/admin/documents/review` lists versions waiting for a decision. `GET /v1/admin/documents/versions/:id/download` streams the file from R2 as an attachment, with `nosniff` and `no-store`, and writes an audit entry. Filenames come from `safeFilename`. Deleted documents are never served. Not built: client-side download and the review screen.
- **Section 17, workflows.** `ticket.opened` and `ticket.escalated` are now emitted from the support service. Emission is best effort: the ticket change commits first, a failed emit is logged and not retried. Not built: `set_field` and the visual builder.
- **Section 8, client portal.** Client notifications are keyed `client:<contactId>`. `GET /v1/portal/notifications` lists them and `POST /v1/portal/notifications/:id/read` marks one read, scoped to the signed-in company. Adding a deliverable notifies the client. Not built: notifications for other events, company profiles, and the portal notification screen.
- **Section 9, project management.** Migration `0010_task_timeline` adds `project_tasks.start_date`, with a format check, and the API validates start against due. `GET /v1/admin/projects/:id/timeline` returns Gantt rows (start and end fall back to each other), dependencies, overdue flags, and warnings for dates that conflict with a dependency or are missing. Not built: the Gantt, timeline and calendar screens, budgets per project, and change requests.

Checks: `unit-phase7.cjs` (7 checks) covers the new pure rules and runs in CI. The existing 6 scripts still pass.

Not compiled. Run `npm run typecheck` in `apps/api` and `npx tsc --noEmit` in `apps/web` first, then `npm run db:migrate` to apply 0010.

## Session 15: email provider, team skills and reviews, maintenance contracts, content locales (not compiled or run)

- **Section 21, email.** `ResendEmailProvider` sends through Resend's HTTP API with `fetch` (no new dependency). The outbox uses it when `RESEND_API_KEY` and `EMAIL_FROM` are both set, and stays on the no-op provider otherwise. Errors carry only the HTTP status. Request building is in `outbox/email.rules.ts`.
- **Section 10, team.** Skills are normalised (lowercase, de-duplicated, sorted, at most 50). `POST /v1/admin/people/:id/skills` sets them. `GET /v1/admin/people/skills/search?skill=` returns active people with a skill. Performance reviews are one per employee per period (`2026`, `2026-H1`, `2026-Q3`), rated 1 to 5. Adding one needs a 2FA code. Migration `0011`.
- **Section 12, maintenance contracts.** New module `maintenance`: list, create, cancel (2FA code), and `GET /v1/admin/maintenance-contracts/expiring?days=`. Fees are integer paise, capped at 10,000,000.00. The expiring check runs in the API after loading active contracts. That is fine at this size but should move to a SQL range filter later.
- **Section 13, content locales.** `GET /v1/content/:key?locale=fr` returns the translation stored under `key@fr`, or the default-language content, and says which locale it served. Supported: en, es, fr, de. The web `readContent(key, locale)` accepts a locale. **Not built:** admin editing of translations, a locale switcher, and locale detection in the site.

Checks: `unit-phase8.cjs` (9 checks) covers the new pure rules and runs in CI. All 8 pure-rule scripts pass. Every changed TypeScript file parses with no syntax errors.

Not compiled. Run `npm run typecheck` in `apps/api` and `npx tsc --noEmit` in `apps/web` first, then `npm run db:migrate` to apply 0010 and 0011. Set `RESEND_API_KEY` and `EMAIL_FROM` before expecting marketing or workflow email to send.

## Session 16: admin screens for existing APIs (not compiled or run)

- New admin screens: `/admin/dashboard/reports` (saved report definitions, run with comparison), `/admin/dashboard/follow-ups` (create, owner filter, mark done, move date), `/admin/dashboard/maintenance` (create, expiring-in-60-days count, cancel with a 2FA code). All three are linked from the admin sidebar.
- Each file parses with no syntax errors. The type check could not run in the sandbox because dependencies are not installed.

Still without a screen: workflows, marketing campaigns and consents, lifecycle, CMS revisions and schedules, documents review and versions, AI requests, team attendance, reviews, skills and offboarding checklist, project risks, changes, client-account roles, and the client portal notifications.

Run `npm ci` and `npm run typecheck` in `apps/web`, then `npm run build`, before relying on these screens.

## Session 17: Gantt timeline screen (not compiled or run in a browser)

- New pure helper `apps/web/src/lib/gantt.ts`: converts timeline rows into percentage positions over the project's full date range (both ends inclusive, UTC day maths), places milestone markers, flags approved milestones, places the today line when today is inside the range, and splits tasks without both dates into an unscheduled list. Reversed dates are drawn as one day.
- New screen `/admin/dashboard/projects/[id]/timeline` uses the existing `GET /v1/admin/projects/:id/timeline` endpoint. Bar colour follows status, with overdue taking priority. The screen shows schedule warnings from the API and links back to the board. The board header links to the timeline.
- Checks: `apps/web/scripts/unit-gantt.ts` (12 checks) passes on Node 22. A new CI job `web-unit` runs it on Node 22, because the web job uses Node 20 and this check needs native TypeScript stripping. The 104 existing API pure-rule checks still pass.
- The TSX pages pass a syntax check. The strict type check covers the pure helper only. Full type-checking of the screens needs `npm ci` in `apps/web`, which was not possible in this sandbox.

Next steps: the calendar view and budgets per project (rest of section 9), then the workflows screen, which is next on the list of screens still missing.

## Session 18: project calendar view (not run in a browser)

- New pure helper `apps/web/src/lib/calendar.ts`: a Monday-first month grid. Tasks appear on every day they span, milestones on their due day, and within a day milestones come before tasks. Neighbouring-month cells fill each row. Today is flagged once.
- New screen `/admin/dashboard/projects/<id>/calendar`: month navigation, a real table with headers for screen readers, overdue and done styling, and "+N more" when a day is crowded. Linked from the board.
- Checks: `apps/web/scripts/unit-calendar.ts` (9 checks) runs in the `web-unit` CI job with the Gantt checks (21 checks in total on Node 22).
- Not done in this session: per-project budgets (needs a migration and API), and the remaining admin screens and infrastructure items listed in the next steps.

Next steps, in priority order: (1) per-project budgets and expenses, with a migration and pure-rule checks; (2) admin screens for workflows, then marketing campaigns, lifecycle, CMS revisions, document versions, AI requests, attendance, reviews and the offboarding checklist, one per session; (3) Redis, Docker and monitoring, which need the hosting decisions made first; (4) browser and end-to-end tests with Playwright, once the screens run against a database; (5) live integration checks against real Cloudflare, Resend and Neon accounts.

## Session 19: budgets, workflows screen, blueprint map (not run against Postgres or a browser)

- **Project budgets (section 9, 7).** Migration `0012_project_budgets` (registered in the journal) adds `project_budgets`, one line per project and expense category, unique per pair. Pure rules in `api/src/budgets/budgets.rules.ts`: validation (known categories, no duplicates, whole non-negative paise under a ceiling) and summary (spend against budget per category, percent used, overspend). Service and controller at `GET` and `PUT /v1/admin/projects/:id/budget`. The PUT needs a 2FA step-up and writes the audit row in the same transaction. Screen at `/admin/dashboard/projects/[id]/budget`.
- **Workflows screen (section 17).** `/admin/dashboard/workflows` lists workflows, switches them on and off with 2FA, creates new ones from a form builder (triggers, up to ten conditions, up to twenty steps), and shows the last 50 runs. Form logic is pure in `apps/web/src/lib/forms.ts`. Linked from the dashboard nav.
- **Checks.** `apps/api/scripts/unit-phase9.cjs` (9 checks, budget rules) and `apps/web/scripts/unit-forms.ts` (12 checks, including checks that the trigger, operator, action and category lists match the API source, so they cannot drift silently). All 104 earlier API checks still pass. Both new scripts run in CI.
- **Blueprint status.** `docs/BLUEPRINT-STATUS.md` is the current status, written from the code. The earlier map was removed because it had drifted from the code.

Not done this session: the admin screens for campaigns, lifecycle, CMS revisions, document versions, AI requests, attendance, performance reviews and the offboarding checklist. Also not done: Redis, Docker, monitoring, browser and end-to-end tests, and live integrations. These need the decisions and accounts listed in the blueprint map.

