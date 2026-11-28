# Quality assurance plan

This records what the test suites cover, where each one runs, and what is still missing. It is written from the test files in the repository.

| Blueprint item | What exists | Where it runs | Status |
|---|---|---|---|
| Unit testing | 98 rule tests in `apps/api/test` (Node's test runner), the older pure-rule scripts in `apps/api/scripts`, and Vitest tests in `apps/web/src/lib` | CI: `api` job (scripts), CI: `web` job (Vitest), and `node --test test/*.test.cjs` in the API job | Written |
| Integration testing | Database-backed flows in `apps/api/scripts/e2e-crm-sales-portal.cjs` (79 checks), and HTTP checks in `apps/api/test/integration` | CI: `api-e2e` job with a Postgres service and a running API | Written. Not yet run in CI |
| End-to-end testing | Browser specs in `apps/web/e2e`: smoke, mega-menu, admin guard, page structure | CI: `web-e2e` job, Playwright | Written. Admin flows that log in with 2FA are not yet covered |
| API testing | HTTP checks on health, errors, admin guards, webhook signatures, the consultant and body limits | CI: `api-e2e`, via `INTEGRATION_API_URL` | Written |
| Regression testing | Every suite above runs on each push | CI | Written |
| Visual regression | Homepage baseline in `apps/web/e2e/visual.spec.ts`, 2% pixel tolerance | Playwright, first run writes the baseline | Written. Baseline not yet committed |
| Cross-browser testing | Chrome, Firefox and Safari projects in `playwright.config.ts` | Playwright. Browsers must be installed in CI | Written. Browser install step not yet in CI |
| Responsive testing | Android and iPhone projects | Playwright | Written |
| Accessibility testing | Structural checks on seven public pages: language, headings, image alt text, named controls | Playwright | Partly written. Not a WCAG audit. An automated audit engine would need a new dependency, and the lockfile would need updating first |
| Security testing | Admin guards, unsigned webhook refusal, body size limit, no stack traces, request id handling | `api-e2e` integration suite | Partly written. No penetration testing and no dependency audit run |
| Load testing | k6 script in `scripts/load/public.k6.js` with latency thresholds | Run by hand against a deployed environment | Written. Not yet run |
| Database consistency testing | Pure rules for money, consent and ledgers, and the e2e script's totals checks | `api-e2e` | Partly written |
| Form validation testing | Enquiry, consultant and webhook input refused when invalid | `api-e2e` integration suite | Partly written |
| Permission testing | Admin routes refused without a session, client role checks in the e2e script | `api-e2e` | Partly written |
| Multi-tenant isolation testing | Not started (the schema has no tenant column) | , | Not started |
| Failure recovery testing | Restore script and runbook exist. Restore has never been rehearsed | , | Not started |
| Real-device testing | Mobile emulation only | Playwright | Not started |
| Release acceptance testing | The master acceptance checklist in the blueprint | , | Not started |

## Known gaps in these suites

- No browser test logs into the admin area with a second factor. That needs a test-only account and a fixed time source.
- The accessibility checks do not measure colour contrast, keyboard order, or focus.
- The visual baseline does not exist until someone runs `npx playwright test visual --update-snapshots` once and commits the result.
- Nothing in this list has been run in this environment, because there is no network access here to install browsers or start the stack.
