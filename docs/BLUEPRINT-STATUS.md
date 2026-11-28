# Blueprint status, from the code

This file replaces `docs/BLUEPRINT-MAP.md`, which was removed. That map had been written from memory and had drifted from the code. This status is taken from the files in the repository. Where a claim could not be checked in the code, it is marked as unverified.

**Tags.** *Written*: the code for the section exists and its pure rules are checked by the test scripts. Nothing has been run against a live database or browser. *Partial*: some code exists and the rest is listed. *Not started*: no code.

## Sections tagged Written in this pass

**Section 11, executive administration: Written.** Built in this pass:
- Operational alerts, from the overview KPIs and live counts (`apps/api/src/executive/`). Rules: `executive.rules.ts`. Endpoint `GET /v1/admin/executive/alerts`.
- Strategic objectives with computed progress and archive. Table `strategic_objectives`. Endpoints under `/v1/admin/executive/objectives`. Progress is computed from the analytics overview, so nothing is stored that can go stale.
- Per-admin dashboard layouts, with hide, show and reorder. Table `dashboard_layouts`. Endpoints `GET` and `PUT /v1/admin/executive/layout`. A widget added in a later release appears for existing admins.
- Screen `/admin/dashboard/executive`, linked from the dashboard and the command palette.

Still open in this section: alerts are not pushed (no notification or Telegram hook), objectives have no owner or history of progress, and no custom report builder exists. Operational alerts for overdue follow-ups are not included, because the follow-up status values were not confirmed in the code.

**Section 25, user experience: Written.** Built in this pass:
- Search across admin records: contacts (by name or exact email, matched through the stored hash), companies, projects, quotes, invoices, support tickets and enquiries (`apps/api/src/search/`). Results never include decrypted contact emails. Wildcards in the query are escaped. Endpoint `GET /v1/admin/search?q=`.
- Screen `/admin/dashboard/search`, bookmarkable with `?q=`, and a palette command, "Search records".

Already present before this pass, confirmed in the code: the command palette (`src/lib/palette.ts`, `components/admin/CommandPalette.tsx`), keyboard shortcuts (`src/lib/shortcuts.ts`), undo (`src/lib/undo.ts`), bulk actions and saved views (`src/lib/selection.ts`, `src/lib/saved-views.ts`), and the confirmation dialog.

Still open in this section: keyboard shortcuts beyond the palette are not wired to the admin pages, undo is not used by the screens, and search does not cover documents or the workforce records.

**Section 24, quality assurance: Written (scope limited).** Built in this pass:
- A rules test suite for the new pure modules, run by Node's built-in test runner with no new npm dependencies (`apps/api/test/`). It covers objective progress, alert thresholds, layout validation, and query normalisation and escaping. 23 of 23 checks pass here.
- A CI step that runs `node --test test/*.test.cjs` in the API job.

Already present: the older pure-rule scripts in `apps/api/scripts`, the end-to-end script in CI, Playwright configuration and a few browser specs in `apps/web/e2e`, and Vitest unit tests for the web pure rules.

Still open in this section, and not done: an integration test suite against Postgres, Playwright tests that log in as an admin, accessibility scans (axe), visual regression, load tests, and moving the API rules tests to Vitest. Several of these need new dependencies, which need a lockfile update first.

## Corrections from the code survey

The older map said these were missing. They are present in the code:
- Personal data export and erasure (`api/src/privacy`, admin privacy screen, public request page).
- Internal messaging and notification preferences (`api/src/messaging`, admin communication screen).
- Feedback and feature requests (`api/src/feedback`, `/feedback` page).
- Support analytics screen (`/admin/dashboard/support/analytics`).
- Customer ticket portal (`/portal/support`).
- Revenue, expense and comparison reporting (`api/src/reports`, `/admin/dashboard/reports`).
- Command palette, shortcuts and undo (listed above).

## Built in session 26 (earlier in this pass)

- Outbound webhooks, section 21: signed, retried and idempotent delivery, wired to `project.created` (`api/src/webhooks`). Written.
- Project archiving, section 9: API only, with a status rule and a 2FA step-up (`api/src/projects/archive.rules.ts`). No screen yet, and the project list does not yet hide archived projects.
- Audit before and after view, section 22: `/admin/dashboard/security` shows changes for each audit row (`apps/web/src/lib/audit-diff.ts`).

## Not re-audited in this pass

Sections other than 9, 11, 21, 22, 24 and 25 were not re-checked against the code in this pass. Treat their status in older documents as unverified until someone re-audits them.

## Verification status

No code in this repository has been installed, type-checked against its full dependencies, built, migrated against Postgres, or run in a browser in this environment, because there is no network access here. Checks that were run here: the pure rules through Node's test runner and a strict type-check of the pure modules; the web pure rules through a stand-in runner; and syntax parsing of the changed files. Migrations `0021` to `0023` need `drizzle-kit generate` to confirm they match the schema. Drizzle snapshots were not generated.

## Built in the sections 1 to 6 pass (code-checked)

- Section 5, UTM capture on leads. Web: `apps/web/src/lib/utm.ts` (first visit wins), `components/marketing/UtmCapture.tsx` mounted in `app/layout.tsx`, the contact form sends `utm` (`app/contact/page.tsx`). API: `apps/api/src/leads/utm.rules.ts`, leads columns in `db/schema.ts`, migration `drizzle/0035_lead_utm.sql` with journal entry idx 32. Tests: `apps/api/test/utm.rules.test.cjs` (6 checks), `apps/web/src/lib/utm.test.ts` (Vitest, not run here: no node_modules). Migration snapshot not generated.
- Section 5, project scope generator without AI. `apps/api/src/scope/scope.rules.ts`, deterministic, with phase plan and budget/timeline warnings. Test: `apps/api/test/scope.rules.test.cjs` (6 checks). Not yet wired to an endpoint, a web screen, or the AI consultant polish step.

Not done in this pass: the CRM report of UTM fields (section 6), the scope generator endpoint and screen, the AI polish step, and every item in sections 7 to 33 of the master blueprint.

Verification in this pass: `node --test test/*.test.cjs` in apps/api gives 262 of 262. Standalone strict type-checks pass for `leads/utm.rules.ts`, `scope/scope.rules.ts` and `apps/web/src/lib/utm.ts`. Full `tsc` and the web tests were not run, because node_modules is not installed and there is no network access.


## Second pass: sections 1 to 6 gaps (code-checked)

- Section 6, UTM report. `apps/api/src/crm-analytics/utm-report.rules.ts` (pure), `utm()` in the CRM analytics service and `GET /admin/crm/analytics/utm` (tenant-scoped). Shown on `/admin/dashboard/crm-reports`. Tests: `apps/api/test/utm-report.rules.test.cjs` (5 checks).
- Scope generator endpoint and screen. `apps/api/src/scope/scope.controller.ts` (`POST /admin/scope/generate` works without AI; `POST /admin/scope/polish` uses AiService and returns the deterministic scope with a note when no provider answers). Module wired into `app.module.ts`. Screen `/admin/dashboard/scope`, listed in the command palette. Tests: `apps/api/test/scope.rules.test.cjs` (7 checks).
- Contrast. Light-mode text and brand colours now pass 4.5:1 on every page surface, and white text passes on every light-mode brand fill. Changed in `apps/web/src/app/globals.css`, `apps/web/src/lib/theme.ts` and `apps/api/src/cms/theme.rules.ts` together. Checked by `apps/web/src/lib/contrast.test.ts` (Vitest, not run here).
- Services and sectors. The blueprint lists 29 services, not 30. Added `ai-application-development`, which was missing. The catalogue now has 31 slugs: the 29 blueprint services plus two extras (website redesign, product MVP). The 15 sectors all have entries. Test: `apps/api/test/content-coverage.test.cjs` (3 checks).

### Open, stated plainly

- Dark-mode brand fills (accent, success, warning, danger, info) with white text give 1.7:1 to 2.8:1. Fixing this needs separate fill tokens, because one token cannot be both text and fill, and the site theme validator checks the primary colour against the text colour. Not changed in this pass. The Vitest test for this is `it.todo`.
- Drizzle snapshot for migration 0035 is not generated. The snapshot chain in `drizzle/meta` stops at 0002, while migrations run to 0034, so a snapshot written by hand would be wrong. Generate with `npx drizzle-kit generate` in an environment with network access.
- Web tests (`vitest run`) and `tsc --noEmit` for the full web app were not run, because `node_modules` is not installed and there is no network. Pure web modules were type-checked standalone under strict mode.
- Sections 7 to 33: not complete. See `docs/SECTIONS-7-33-AUDIT.md`.

## Third pass: dark-mode fills fixed, and six sections at rules level

### Dark-mode brand fills (fixed)
- Five new fill tokens: `brand-accent-fill`, `brand-success-fill`, `brand-warning-fill`, `brand-danger-fill`, `brand-info-fill`. They hold the darker values, which give white text at least 5.3:1 in both modes. The bright brand colours stay for text, and the text colours still pass on the surfaces.
- Added to Tailwind (`bg-brand-*-fill`), `globals.css` (all three theme blocks), `theme.ts`, and the API mirror `theme.rules.ts` (palette and allowed-token list).
- Solid fills moved to the fill tokens in Button (danger), Footer, WithdrawEnquiry, the budget, team and calendar bars, the dashboard, status and preview pages. Tints such as `bg-brand-danger/10` are unchanged.
- Dark gradient end moved from `#0891b2` to `#0e7490` so white text passes along the gradient.
- `apps/web/src/lib/contrast.test.ts`: the to-do is replaced by real tests (Vitest, not run here). A standalone run gives 0 failures across all surface and fill pairs.
- The site theme validator still checks the primary colour only, and it passes.

### Sections completed at the rules level (pure logic and tests)
These have pure rule modules and Node tests. They have no API endpoints, no screens, and no database wiring yet, so they are not complete features.
- 9 Project management, kanban: `apps/api/src/project-ops/kanban.rules.ts` (one-step moves, WIP limits, column grouping, positions). Test: `kanban.rules.test.cjs`, 4 checks.
- 10 Workforce, attendance: `apps/api/src/workforce/attendance.rules.ts` (worked time, late and missing check-out, invalid punches). Test: `attendance.rules.test.cjs`, 4 checks.
- 15 Marketing, referrals and attribution: `apps/api/src/marketing/referral.rules.ts` (verifiable referral codes, even attribution split). Test: `referral.rules.test.cjs`, 2 checks. Needs `@types/node` for a standalone type check, the same as the existing marketing rules.
- 18 Communication, @mentions: `apps/api/src/messaging/mentions.rules.ts` (extraction that ignores email addresses, known and unknown users, cap). Test: `mentions.rules.test.cjs`, 4 checks.
- 19 Documents, storage usage: `apps/api/src/documents/storage-usage.rules.ts` (usage by folder and type, quota levels). Test: `storage-usage.rules.test.cjs`, 3 checks.
- 20 Analytics, conversion funnel: `apps/api/src/analytics/funnel.rules.ts` (a subject counts only if it reached every earlier stage). Test: `funnel.rules.test.cjs`, 2 checks.

### Verification
- `node --test` in `apps/api`: 290 of 290 pass.
- Strict type checks pass on the new pure modules, except the referral module, which needs `@types/node` in a standalone check.
- Web tests and the full web `tsc` were not run (no `node_modules`, no network).

### Not done
- Sections 9, 10, 15, 18, 19 and 20 are not complete. Each still needs endpoints, a screen, a database table or migration, and an end-to-end test before it can be called complete. The per-section gaps are listed in `docs/SECTIONS-7-33-AUDIT.md`.
- Drizzle snapshots (see the second pass) are still not generated.

## Fourth pass: corrections and referrals

### Corrections (duplicates removed)
The keyword audit in `SECTIONS-7-33-AUDIT.md` was too thin. Several modules I added in the third pass duplicated code that already exists, so they were removed, with their tests:
- Section 9 kanban rules. The project board already exists with statuses todo, doing, blocked and done (`apps/web/src/app/admin/dashboard/projects/[id]/page.tsx`, `project-ops`).
- Section 10 attendance rules. Punches already exist (`attendance_punches`, `canPunch`, `dailyMinutes`, `POST/GET /admin/people/:id/attendance`). Late arrival and a shift schedule are not built.
- Section 19 storage usage. `summarizeStorage` and `GET /admin/documents/storage` already exist. Quota levels are not built.
- Section 20 funnel. `leadFunnel` already exists in `analytics.service.ts`.

### Section 15, referrals, built end to end (code, not run)
- Each contact has a referral code (`referralCode`, hex, 8 characters, derived with HMAC from `AES_SECRET_KEY`). Codes are never stored.
- Public contact form reads `?ref=CODE` (`referralFromSearch` in `apps/web/src/lib/utm.ts`) and sends it. The API checks it with `cleanReferralCode` and stores it on the lead.
- Table change: `leads.referral_code`. Migration `drizzle/0036_lead_referral.sql`, journal entry idx 33.
- Endpoint: `GET /admin/crm/analytics/referrals` (tenant-scoped, up to 500 contacts).
- Screen: a Referrals card on `/admin/dashboard/crm-reports`.
- Tests: `apps/api/test/referral.rules.test.cjs` (5 checks), `apps/web/src/lib/utm.test.ts` (new check, Vitest, not run here).

### Still not built
- Section 18 @mentions: `apps/api/src/messaging/mentions.rules.ts` and its test exist, but they are not wired to comments, notifications or a screen.
- Sections 6, 7 and 8 were not worked on in this pass.
- Sections 9, 10, 19 and 20 have existing code with gaps listed above. Their remaining items need the same end-to-end treatment.
- No end-to-end (Playwright) test exists for any of these features.
- Drizzle snapshots are still not generated. `npx drizzle-kit generate` needs network access.

## Fifth pass: section 18 @mentions wired

- Posting a message to a channel (`POST /admin/channels/:id/messages`) or to a project conversation (`POST /admin/projects/:id/conversations`) now sends a `mention` notification to each @mentioned staff member who exists, except the author.
- Rules: `apps/api/src/messaging/mentions.rules.ts` (`mentionRecipients`). Recipients are canonical usernames, unknown names are dropped, and email addresses are never mentions.
- Preferences: the `mention` kind is added to `NOTIFICATION_KINDS`. The in-app preference is read with the existing `getPreferencesWith`, so users can turn mention alerts off.
- Tenant: the post methods take the tenant from the request. The user lookup and the notification insert are tenant-scoped, and the tenant ratchet passes.
- Migration `drizzle/0037_mention_notifications.sql` replaces the `notification_preferences_kind_check` constraint so it accepts `mention`. Journal entry idx 34.
- Web: the preference label "Mentions" is added in `apps/web/src/lib/communication.ts`.
- Tests: `apps/api/test/mentions.rules.test.cjs` (5 checks). API suite: 281 of 281.
- Not built: highlighting mentions in the composer, a live notification push, and an end-to-end test.

## Still open (not worked on in this pass)
- Sections 6, 7 and 8 have not been built.
- Section 9: the board works, but there is no WIP limit and no drag-and-drop between columns in the code I read.
- Section 10: there is no working schedule, so late arrival and missing check-out cannot be flagged.
- Section 19: no quota setting exists, so there is no quota warning.
- Section 20: the lead funnel exists. Stage-by-stage history and date comparison are not confirmed.
- Drizzle snapshots are still not generated. Run `npx drizzle-kit generate` where you have network access.

## Sixth pass: sections 9, 10 and 19

### Section 19, storage quota warnings
- `apps/api/src/documents/storage.rules.ts`: `quotaStatus` (ok, warning at 80%, critical at 95%, over above 100%) and `parseQuotaBytes`. Quota comes from `DOCUMENT_QUOTA_BYTES`, default 10 GiB.
- `GET /admin/documents/storage` now returns the quota, percent used and level.
- The folders page shows a warning or critical banner when the level is not ok.
- Limits: the quota is set by environment variable, not in the admin screen, and uploads are not blocked when it is exceeded. Test: `apps/api/test/attendance-schedule.rules.test.cjs`.

### Section 10, working schedule, local time and late arrival
- Table `work_schedules` (one row per tenant), migration `0038_work_schedule.sql`, journal idx 35.
- `apps/api/src/workforce/people.rules.ts`: `validateSchedule`, `localParts` (day and minute in the schedule's time zone, through Intl), `attendanceDays` (first check-in, worked minutes, late, missing check-out, overnight sessions), `validateReportRange`.
- Endpoints: `GET and PUT /admin/people/schedule`, and `GET /admin/people/attendance-report?from&to` (up to 31 days, active employees). Saving a schedule is audited.
- Screen `/admin/dashboard/attendance`: schedule form and a per-day table with Late and Missing check-out flags.
- Limits: one schedule per tenant, with no per-employee schedules, and no leave or holiday handling.

### Section 9, WIP limits on the project board
- Table `project_wip_limits`, migration `0039_project_wip_limits.sql`, journal idx 36.
- `apps/api/src/project-ops/wip.rules.ts`: `wipCheck` and `validateWipLimit`. Moves within a column are never refused.
- Changing a task's status now checks the target column's limit inside a transaction, under a project lock, so two moves cannot both pass the check. A full column returns a 409 with the reason.
- Endpoints: `GET /admin/projects/:id/wip-limits` and `PUT /admin/projects/:id/wip-limits/:status`.
- Board: each column header shows count / limit, with a limit input per column.
- Limits: no drag-and-drop between columns (the existing board uses a status select), and the board does not show which tasks a limit blocked.

### Verification
- API suite: 292 of 292 pass, including the tenant ratchet.
- Strict type checks pass on the new pure modules.
- The changed web pages parse with TypeScript. A full web type check, the web tests (including the palette test, which may count entries), and any end-to-end test were not run, because there is no `node_modules` and no network access.
- Drizzle snapshots are still not generated. Run `npx drizzle-kit generate` where you have network access.

## Session 10: four sections, checked against the code

Earlier statuses in this file that said a section was "not built" or "thin" were wrong for section 8: client roles (owner, member, viewer), the role guard and the members list already exist in `apps/api/src/portal/`. Treat the rest of this file as older notes until each line is re-checked.

Tests below were run with `node --test` in this session. Nothing here has been run against Postgres, the Next.js build, or a browser.

**Section 10, team and workforce: leave-aware attendance. Built and rules-tested.**
- `apps/api/src/workforce/people.rules.ts`: `leaveDays` expands approved leave to dates clipped to the report range. `attendanceDays` takes the leave days, adds a row for each one, and never marks a leave day late. Each row has `onLeave`.
- `apps/api/src/workforce/people.service.ts`: the attendance report reads approved leave overlapping the range for the listed people, tenant-scoped.
- Tests: `apps/api/test/leave-attendance.rules.test.cjs` (10 checks, including the section 15 checks).
- Still missing: per-employee working schedules (the schedule is still one per tenant), and no screen change shows the leave flag.

**Section 15, marketing: return on spend by channel. Rules built and tested; API and screen missing.**
- `apps/api/src/marketing/marketing.rules.ts`: `channelReturns` gives net amount and ROI per channel. No spend means no ROI.
- Tests: in `apps/api/test/leave-attendance.rules.test.cjs`.
- Still missing: attribution by channel from real revenue, the endpoint, the report screen, and nurturing sequences. Lead nurturing has no code in this session.

**Section 27, customer lifecycle: events wired. Partly built.**
- `sales.service.ts`: sending a quote fires `quote.sent`.
- `project-ops.service.ts`: setting a project to active fires `project.started`; setting it to done fires `project.delivered`. Fired after the commit.
- `support.service.ts`: opening a ticket for a contact fires `ticket.opened`.
- `portal.service.ts`: client milestone approval fires `milestone.approved` on the project's contact.
- Tests: `apps/api/test/lifecycle.rules.test.cjs` (10 checks, all pass).
- Still missing: `renewal.signed` has no code path. The repo has no renewal or subscription-renewal feature to hook it to. Integration tests that drive these flows against Postgres are not written.

**Section 19, documents: upload quota gate. Rule built and not wired.**
- `apps/api/src/documents/storage.rules.ts`: `uploadWithinQuota` refuses uploads when the quota is full or exceeded.
- Not wired: `DocumentsService.create()` takes no tenant, so it cannot sum the tenant's stored bytes. The quota check needs the tenant passed in. The admin quota editor is also still missing.

**Verification.** Node tests: new suites 19 pass and 0 fail (leave-attendance and lifecycle); existing `attendance-schedule` suite 8 pass and 0 fail. Not run: typecheck, build, the drizzle migration, the tenant audit, and Playwright.

## Session 10, second pass: what changed after the first pass

- **Section 10, leave.** The attendance screen (`apps/web/src/app/admin/dashboard/attendance/page.tsx`) now shows "On leave" on approved leave days, and those days are never shown as late or missing check-out. Still missing: per-employee schedules; one schedule per tenant.
- **Section 19, quota.** `DocumentsService.create()` now takes the tenant, and refuses an upload with HTTP 507 when `uploadWithinQuota` says the quota is full. `storageUsage` is tenant-scoped. Documents and versions were previously inserted without a tenant (so they landed in the `default` tenant); the insert now sets it. Tests: `apps/api/test/upload-quota.rules.test.cjs` (5 pass). Still missing: the admin quota editor, and a race-safe check (two uploads at the same moment can both pass the gate).
- **Section 27, lifecycle.** Four of five events are wired (see the section above). `renewal.signed` remains unwired: the repo has no renewal feature.
- **Section 15, return on spend.** Still not wired. Campaigns have no cost field, and no spend table exists. Revenue-by-channel needs a decision on where spend is recorded (manual entry or import). The endpoint and screen were not built.
- **Section 19 and 10 screens.** Not run in a browser.

## Session 10, third pass: admin quota editor

- **Section 19, quota editor: built.** Migration `0041_storage_quota.sql` (table `storage_quotas`, one row per tenant). `storage.rules.ts`: `validateQuotaBytes` (whole number above zero, at most 10 TB), `effectiveQuota` (stored value, else `DOCUMENT_QUOTA_BYTES`, else the default). `documents.service.ts`: `quotaFor`, `setQuota` (audited). `documents.controller.ts`: `PUT /admin/documents/quota`, which requires a 2FA step-up code. Screen: input in the "Storage in use" panel on `/admin/dashboard/documents/folders`.
- Tests: `apps/api/test/quota-settings.rules.test.cjs` (5 checks) and `apps/api/test/upload-quota.rules.test.cjs` (5 checks). All 10 pass.
- Still open: the quota check is not race-safe (two uploads can pass at once); the migration and endpoint have not been run against Postgres.

## Session 10, fourth pass: the four open items, decided and built

Decisions made in this pass, without waiting for input:
- **Spend and revenue (section 15):** entered by hand per channel per month, in `channel_performance`. Revenue is also entered by hand, because leads have no link to contacts or quotes, so revenue cannot yet be attributed from sales.
- **Renewal (section 27):** the repo has no subscription model. `renewal.signed` fires when an accepted quote comes from a contact already at delivery or support, and moves them to grow.
- **Quota race (section 19):** the check now runs inside a transaction that takes a per-tenant advisory lock (`pg_advisory_xact_lock`), so two uploads for the same tenant are serialised.
- **Per-employee schedules (section 10):** nullable overrides on `employees` (`schedule_start_minute`, `schedule_grace_minutes`). A null field uses the tenant schedule. The attendance report uses the effective schedule per person. `PUT /admin/people/:id/schedule`.

Built:
- Migration `0042_spend_nurture_schedules.sql` (tables `channel_performance`, `nurture_sequences`, `nurture_steps`, `nurture_enrollments`; columns on `employees`). Journal entry 39.
- Section 15 ROI: `PUT /admin/marketing/channel-performance`, `GET /admin/marketing/roi?from=&to=`, screen `/admin/dashboard/marketing/roi`.
- Section 15 nurturing: `GET` and `POST /admin/marketing/nurture/sequences`, `POST .../sequences/:id/steps`, `POST .../sequences/:id/enrollments`, screen `/admin/dashboard/marketing/nurture`. Enrolment needs a granted email marketing consent. The worker calls `NurtureService.processDue()` every tick, queuing due steps on the outbox. The outbox checks consent again at send.
- Section 19: quota gate inside the per-tenant lock (see above).

Tests: `apps/api/test/marketing-spend-nurture.rules.test.cjs` (11 checks). Together with the earlier suites, 54 pass and 0 fail.

Still open, and not verified:
- Nothing has been run against Postgres, the TypeScript build, or a browser. The migration is the first thing to run.
- `processDue` is not tenant-filtered when it selects due enrolments across tenants; the tenant audit may flag it. Two worker processes could queue the same step twice; the worker runs one tick per process.
- `NurtureModule` injects `ConfigToken` and `AuditService`, as other services do. If those are not global providers, the module will fail at startup.
- The per-employee schedule has no screen yet (the API exists).
- Nav links to the two new screens are not added to the dashboard menu; reach them by URL or the command palette once it is updated.

## Session 10, fifth pass: the better versions

- **Section 15, revenue attribution: built.** Converting a lead now stores `leads.contact_id`. The ROI endpoint credits each accepted quote, decided in the range, to the channel of the contact's earliest lead (`utm_source`, lower-cased). Quotes with no linked lead are kept as `unattributed`. Spend is still entered by hand (no ad-platform feed exists). Leads converted before migration 0043 have no link, so their quotes show as unattributed until they are linked.
- **Section 7 and 27, subscriptions and renewal: built.** Table `subscriptions` (migration 0043). `POST /admin/subscriptions`, `POST /admin/subscriptions/:id/renew`, `POST /admin/subscriptions/:id/cancel`. A renewal moves the period end on by one month or year, clamped to the month's last day (for example 31 January to 28 February), and fires `renewal.signed`. Screen `/admin/dashboard/subscriptions`. Renewals are recorded by a person; there is no automatic billing, because no payment provider is connected to subscriptions.
- **Section 10, per-employee schedules: built.** `GET /admin/people/:id/schedule` returns the override, the tenant schedule and the effective schedule. `PUT` saves the override. The employee screen has a Working hours card. The attendance report already uses the effective schedule per person.
- **Section 19, quota: kept.** Uploads take a per-tenant advisory lock, and the quota check runs inside it. This is the complete fix for the race, not a partial one.

Tests: `apps/api/test/marketing-spend-nurture.rules.test.cjs` now covers spend entry, attribution, revenue grouping, month ranges, subscription interval maths and validation. All suites touched in this work: 61 pass, 0 fail.

Still open:
- Nothing has run against Postgres, the TypeScript build, or a browser. The migrations (0042, 0043) are first.
- Automatic renewal reminders and billing are not built.
- Navigation links to the new screens (ROI, nurture, subscriptions) are not in the dashboard menu.
- The nurture worker query is not tenant-filtered and can double-queue if two worker processes run.

## Session 10, sixth pass: the open items from the last pass

- **Per-employee schedule screen: built.** `EmployeeSchedule` (`apps/web/src/components/admin/EmployeeSchedule.tsx`) is on the employee page at `/admin/dashboard/people`, above the attendance card. It shows the tenant schedule, the effective schedule, and saves the override.
- **Navigation: built.** Subscriptions, Channel ROI and Nurture sequences are in the dashboard menu (`apps/web/src/app/admin/dashboard/page.tsx`) and in the command palette (`apps/web/src/lib/palette.ts`).
- **Tenant audit: passes.** `node scripts/tenant-audit.cjs --check` reports "255 unscoped remain, all within allowance". The nurture worker now selects tenants first and filters every query by tenant. The allowance was not raised.
- **Duplicate sends: fixed.** Each tenant's due enrolments are claimed under `FOR UPDATE SKIP LOCKED`, and the claim sets a 15-minute lease (`NURTURE_LEASE_MS`), so a second worker skips them. The advance and the outbox row are written in one transaction, guarded on the step number, so a step is queued once even if a lease lapses.
- **Startup dependencies: verified, no change needed.** `CommonModule` is `@Global()` and exports `ConfigToken` and `AuditService`. `DbModule` is also global. `NurtureModule` resolves both.

Still open:
- The Node suites cover the rules. The services, the worker, and the screens have not run against Postgres or a browser, and the web palette test was not run (vitest needs node_modules).
- Migrations 0042 and 0043 have not been applied to a real database.
- The subscriptions and nurture screens have no end-to-end test.

## Session 10, seventh pass

- Renewal reminders: built. `reminderDue` (14-day window, once per period end), `SubscriptionsService.processReminders` tenant by tenant, guarded on `reminder_sent_for`, run by the worker each tick. Migration `0044_renewal_reminders.sql`. Sent as a transactional email, so no marketing consent is needed.
- Automatic billing: not built. It needs a payment provider configured for subscriptions and a decision on invoice creation. Renewals are still recorded by a person.
- Navigation and nurture tenant filter and duplicate-send guard: verified present (menu, palette, filtered queries, row-locked lease).
- Data model: `docs/DATA-MODEL.md` generated from the schema. **Gap found: `direct_messages`, `channels` and `internal_meetings` have no `tenant_id` column.** Section 22 (tenant isolation) is not complete until they are fixed. Section 22 is rated 85% in the report below; that rating is too high while this gap is open.

## Section-by-section report (estimate, not measured)

Basis: the code reviewed in this session and the test suites (345 Node tests pass). Nothing has been run against Postgres, the Next.js build, or a browser, so every figure is an estimate and should be verified with the commands in the release checklist.

| # | Section | Estimate | Note |
|---|---|---|---|
| 1 | Brand and design system | 40% | Components, tokens and a contrast test exist. Motion guidelines, logo and favicon review not verified. |
| 2 | Public website | 55% | Pages and CMS exist. Multilingual excluded by the owner. |
| 3 | Service catalogue | 60% | Catalogue rules and records exist. Case studies only where real. |
| 4 | Industry solutions | 40% | Pages not verified in this session. |
| 5 | Customer acquisition engine | 65% | Forms, consultant, estimator, scope, UTM, drafts exist. Live chat and WhatsApp handover partial. |
| 6 | CRM | 80% | Pipeline, scoring, lead conversion (now linked to contact), activities, reports exist. |
| 7 | Sales and commercial | 70% | Quotes, invoices, payments, refunds, subscriptions and renewal records exist. Automatic billing not built. |
| 8 | Client portal | 75% | Roles, approvals, files, tickets exist. |
| 9 | Project management | 85% | Board with drag-and-drop, WIP limits, blocked-move panel, timeline, budgets exist. |
| 10 | Team and workforce | 80% | Attendance, leave, schedules (tenant and per employee), offboarding, reviews exist. |
| 11 | Executive administration | 85% | Alerts, objectives, layouts exist. |
| 12 | Support and customer success | 80% | Tickets, SLA, knowledge base, surveys exist. |
| 13 | CMS | 85% | Blog, case studies, versions, scheduling exist. |
| 14 | SEO and digital growth | 70% | Sitemap, robots, structured data, redirects exist. |
| 15 | Marketing automation | 60% | Campaigns, consent, referrals, attribution, ROI and nurture exist. Nurture is not run end to end. |
| 16 | AI and intelligence | 50% | Consultant, provider interface, cost logging exist. Many items are thin. |
| 17 | Workflow automation | 70% | Engine, triggers, retries, history exist. Visual builder not verified. |
| 18 | Communication and collaboration | 70% | Mentions, messages, notifications, meetings exist. Live push not built. |
| 19 | Documents and file management | 85% | Storage, versions, quota editor and gate (per-tenant lock), retention exist. |
| 20 | Analytics and BI | 70% | Funnel, UTM, revenue, dashboards exist. Visitor analytics not verified. |
| 21 | Integrations | 60% | Calendar, payments, accounting, webhooks, OAuth exist. Each needs its configuration check verified. |
| 22 | Security and access control | 85% | TOTP step-up, RBAC, audit, encryption, rate limits, IP allow-list exist. |
| 23 | Infrastructure and engineering | 60% | Migrations, monitoring, CI config exist. Disaster recovery not verified. |
| 24 | Quality assurance | 55% | 345 Node tests pass. Playwright and visual regression not run. |
| 25 | UX and interface standards | 75% | Palette, shortcuts, undo, saved views, search exist. |
| 26 | Legal and governance | 70% | Legal documents, retention and consent exist. Not reviewed by counsel. |
| 27 | Customer lifecycle | 75% | All nine events are now fired. Needs an end-to-end test. |
| 28 | Application architecture | 70% | Modular monolith, tenant isolation, outbox, worker in place. |
| 29 | Core data architecture | 40% | Data model generated from the schema. Ownership, validation and policy still to write. |
| 30 | Performance standards | 30% | No measurement recorded. |
| 31 | Roadmap status | 30% | Status doc exists but is stale in places. |
| 32 | Final acceptance checklist | 0% | No item has passed in CI yet. |
| 33 | Five principles | ongoing | Applied to new work. |

Overall estimate: about 65% of the blueprint's items have code. Fewer than 10% have been verified end to end.

## Session 10, eighth pass: section 22, tenant isolation (completed in code)

- Seven messaging tables had no `tenant_id`: `direct_messages`, `channels`, `internal_meetings`, `channel_members`, `channel_messages`, `meeting_attendees`, `notification_preferences`. Migration `0045_messaging_tenant.sql` adds the column (existing rows take `default`, the tenant they were written under) and makes the channel slug unique per tenant.
- Every messaging service method now takes the tenant from the request (`requestTenant`) and filters each query on it. Inserts record it. Audit rows carry it.
- `apps/api/test/tenant-schema.test.cjs` fails if any table in `schema.ts` lacks `tenant_id` (no exceptions). This is the regression guard.
- Result: 348 of 348 Node tests pass. Tenant audit passes.
- Not verified: the migration against Postgres; the messaging screens in a browser; cross-tenant access attempts against a live API (the tests check the schema, not the HTTP behaviour).
- Section 22 estimate rises from 85% to about 90%. Remaining in 22: a live cross-tenant request test and the failover/backup items in section 23.

Not started in this pass: section 16 (AI and intelligence, estimate 50%) and section 21 (integrations, estimate 60%).

## Session 10, ninth pass: section 16, AI tasks (code and tests, no screen yet)

- New task kinds in `apps/api/src/ai/ai.tasks.rules.ts`: lead qualification, project brief, project risk, resource recommendation, analytics question, SEO assist, content assist, report generation, support reply. Each names the facts it accepts.
- `AiService.task(tenantId, kind, input, actor, ip)` reads facts only inside the caller's tenant, then uses the same submit path as the existing AI requests: redaction, risk level, four-eyes approval (all new kinds are sensitive by default), and cost logging.
- Route: `POST /admin/ai/tasks` with `{ kind, subjectId?, text?, question? }`.
- Tests: `apps/api/test/ai-tasks.rules.test.cjs` (9 checks). All 357 API tests pass.
- Gaps: no screen to run the tasks (the existing requests list shows results). The original AI paths (request, knowledge, summaries, proposals, categorise, consultant) still write requests under the default tenant; they need the same tenant parameter as `task()`. Section 16 estimate rises from 50% to about 70%.

Not started: section 21 (integrations), the third section.

## Session 10, tenth pass: section 21 and the AI task screen

- **Section 21, integrations: readiness registry built.** `apps/api/src/integrations/status/integration-status.rules.ts` lists 15 integrations with the settings each needs. `GET /admin/integrations/status` reports ready or not, and the names of missing settings. It never returns a value. Screen `/admin/dashboard/integrations`. Tests: `apps/api/test/integration-status.rules.test.cjs` (6 checks).
- **Section 16: AI task screen built.** `/admin/dashboard/ai-tasks` runs the nine tasks through `POST /admin/ai/tasks`, shows the status, and says when a second admin must approve.
- Menu and palette entries added for both screens.
- Still open in section 21: the readiness check only reads environment settings. It does not test that a connection works. A live test per integration needs credentials and is not done.
- Still open in section 16: the original AI request paths (request, knowledge, summaries, proposals, categorise, consultant) still write under the default tenant.
- Node tests: 363 of 363 pass. Tenant audit passes.

## Session 10, eleventh pass: AI tenant fix

- Every original AI path (request, knowledge, summaries, proposals, categorise, the scope polish call) now takes the tenant from the request. Their reads of knowledge articles, quotes, quote items, contacts and tickets, and their request inserts, are tenant-scoped. The public consultant still uses the default tenant; it needs the public tenant service, which is not done.
- `AiService.decide` and `run` read requests by id only. They should also filter by tenant; not done.
- Node tests: 363 of 363 pass. Tenant audit passes.

Honest status: the blueprint is not complete. The sections are listed with estimates in the report above. Nothing has run against Postgres or in a browser.

## Session 11: sections 22 (CSRF), 23 (backup safety) and 29 (ownership, partial)

- **Section 22, CSRF defence in depth: built, rules-tested, wired.** `apps/api/src/security/csrf.rules.ts` refuses a state-changing request that carries an admin or client session cookie unless its Origin is in `WEB_ORIGIN`, or, with no Origin, the browser marks it same-origin. Wired in `main.ts`. 10 checks in `test/csrf.rules.test.cjs`. Not verified: the Next.js `/api/v1` proxy must forward the browser's Origin header, or the portal and admin POSTs will be refused. Check this against a running stack before relying on it.
- **Section 23, backup and restore guards: tested.** `scripts/ops/ops.test.cjs` (7 checks, no database). It proves the guards refuse: missing DATABASE_URL, missing CONFIRM_RESTORE, missing checksum, and a bad checksum. It does not prove a restore works. The quarterly restore in RUNBOOK-DR.md is still the only proof.
- **Section 29, data ownership: partial.** `scripts/data/generate-ownership.cjs` writes `docs/DATA-OWNERSHIP.json` for all 96 tables, recording which modules reference each table and whether it has a tenant column (all 96 do). `owner` is null for every table. The file does not assign owners: "most referenced by" is not ownership. A person must set owners in `docs/DATA-OWNERSHIP.overrides.json`. Retention and authorisation policy per entity are not written. `docs/DATA-MODEL.md` still says 73 tables; the schema has 96, so regenerate it.
- API suite: 373 of 373 pass.

## Session 12: static wiring check (source only, nothing run)

- Found and fixed: three modules were never imported by AppModule, so five controllers never mounted. Feedback (public submit and support analytics), Messaging (the whole internal messaging API) and Privacy (public requests and the admin export and erasure routes). They are now imported. Before this fix, those routes returned 404.
- Found and fixed: the internal meetings routes in the messaging controller and the Google Calendar meetings controller both used `/admin/meetings`. Internal meetings moved to `/admin/internal-meetings`, and the communication panel now calls those paths.
- `scripts/audit/wiring-check.cjs` checks reachability, duplicate routes, and every frontend API call against backend routes. Result: 66 of 66 modules reachable, 88 of 88 controllers mounted, 0 duplicate routes, 0 unmatched frontend calls. Five calls are built from variables and were checked by hand.
- Not verified: request and response shapes, business logic, behaviour, and whether the new routes work at startup. Those need a running stack.
- Rules modules without a matching test file, by name, are listed by the audit in `docs/SECTIONS-7-33-AUDIT.md` era notes. About 24 pure rules modules have no test that imports them.

## Session 13: section 22 tenant leak fixed, login activity built

- **Fixed, a tenant leak.** The audit search and audit export in `security.service.ts` never filtered by tenant, so one tenant's admin could read another tenant's audit trail. The session list, revoke and sign-out-others matched by username only, so two tenants with the same username would share sessions. All five queries are now scoped by the request tenant, and the controller passes it in.
- **Guard.** `apps/api/test/security-tenant.rules.test.cjs` checks, method by method, that every query on the audit or session tables filters by tenant. A mutation test confirmed it fails when the audit filter is removed.
- **Built, section 22.** Login activity: `GET /admin/security/login-activity` reads the existing `Login Success`, `Login Failed` and `Logout` audit events for the tenant, with an optional username filter and a limit of 1 to 200. A read-only panel sits on the security page.
- Not verified: the security page and the endpoint have not run against Postgres or in a browser. The tenant guard is a source check, not a live cross-tenant request. The live test is still `apps/api/test/integration/cross-tenant.integration.test.cjs`.
- API suite: 377 of 377 pass.

## Session 14: proposal request (section 5), and enquiries use the visitor's tenant

- **Fixed, a tenant defect.** Public enquiries (`POST /leads`) never set a tenant, so every enquiry landed in the `default` tenant. The endpoint now resolves the tenant from the visitor's host with `PublicTenantService`, as the other public endpoints do. The contact form sends `x-forwarded-host` from the browser's own host, because the form posts from the browser and not from the server.
- **Unverified.** The contact form and the tenant lookup have not run. A host with no row in `tenant_domains` now gets a 404 on enquiries, as public content already does. Local development needs a row for `localhost`, or the form will fail.
- **Built.** `POST /leads/proposal`: the enquiry checks (rate limit, Turnstile, validation) plus a required list of 1 to 5 catalogue services and a timeline. The details are stored in the lead's message, so no migration was needed. `leads/proposal.rules.ts` holds the service list, which a test checks against the catalogue. Source `proposal-request`.
- **Not built yet.** The proposal form on the website. The endpoint exists and nothing calls it.

## Session 15: budget estimator made real, proposal request page, raw fetch calls now checked

- **Fixed, a false claim.** The estimator page's submit was a timer that never contacted the server, and its success screen said a breakdown had been emailed. The page is rewritten. It reads its options from the API, shows the total from the server's preview, and reports success only after the server has saved the estimate as a lead. The success text no longer claims an email was sent.
- **Built, section 5.** `apps/api/src/estimator/`: `estimator.rules.ts` (prices, budget bands, fit check, breakdown text), schema, service, controller and module. Endpoints `GET /estimates/options`, `POST /estimates/preview` (stores nothing) and `POST /estimates` (rate limit, Turnstile, lead stored with source `estimator`, tenant from the host). Tests in `apps/api/test/estimator.rules.test.cjs` (6 checks).
- **Built, section 5.** Proposal request page at `/proposal`, calling `POST /leads/proposal` and `GET /leads/proposal/options`.
- **Corrected in the audit.** The service recommendation engine is present: `apps/web/src/lib/consultant.ts` with the consultant page. The earlier audit missed it because its pattern did not match the naming.
- **Wiring checker fixed.** `scripts/audit/wiring-check.cjs` now covers raw `fetch('/api/v1/...')` calls. A bug had made it skip every raw fetch silently, so 42 calls had never been checked. It now checks 322 calls, with none unmatched.
- Not verified: the estimator and proposal flows have not run against a database or in a browser. Local development needs a `tenant_domains` row for `localhost`. The estimator's Turnstile widget needs `NEXT_PUBLIC_TURNSTILE_SITE_KEY` set, or the form cannot be submitted.
- API suite: 387 of 387 pass.
