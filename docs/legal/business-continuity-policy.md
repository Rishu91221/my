# Business continuity policy

Status: internal policy draft. Owner: operations lead. Review: every six months, and after every declared incident or material infrastructure change.

Not legal advice. Recovery targets below must match the values actually tested in `docs/RUNBOOK-DR.md` before this policy is shared with a client.

## 1. Purpose
This policy keeps Nova Horizon able to take enquiries, deliver client work and protect client data when a significant disruption occurs. It covers the platform (API, web application, client portal), the database, file storage, third-party services and the people who run them.

## 2. Scope
- Platform services: the public website, admin dashboard, client portal and API.
- Data: PostgreSQL database, object storage for client files, backups and audit logs.
- Third parties: hosting, database, email, payment gateway, WhatsApp Business API and the AI provider (see `vendor-register.md`).
- People: named roles in section 5.

## 3. Impact categories and recovery targets

| Category | Example | Recovery time objective (RTO) | Recovery point objective (RPO) |
|---|---|---|---|
| Critical | Client portal or API unavailable; data corruption | 4 hours | 1 hour |
| High | Admin dashboard unavailable; enquiry notifications delayed | 1 business day | 4 hours |
| Medium | Analytics, reports or non-core integrations unavailable | 3 business days | 24 hours |

Targets are commitments to measure, not claims. They are checked by restore drills (section 7).

## 4. Preventive measures
4.1 Database backups run automatically each day. Scripts live in `scripts/ops/backup-db.sh` and `scripts/ops/restore-db.sh`.
4.2 Backups are encrypted in transit and at rest, and stored in a separate location from the primary database.
4.3 Object storage uses versioning, so accidental overwrites and deletions can be reversed.
4.4 Infrastructure is defined as code (`docker-compose.yml`, `render.yaml`) so that services can be rebuilt on another host.
4.5 Health checks, uptime monitoring and error tracking alert the on-call engineer.
4.6 Secrets are held in the hosting provider's secret store, never in the repository.

## 5. Roles
- **Incident lead**: engineering lead. Decides on the response and declares recovery.
- **Communications lead**: operations or marketing lead. Informs affected clients and the public status page.
- **Data protection lead**: decides whether personal data was affected and whether notice is due under `incident-response-procedure.md`.
- **Vendor contact**: finance or operations lead, who holds the vendor support route.

Each role has a named deputy, recorded in the operations runbook. [Names and deputies to be filled in.]

## 6. Response procedure
1. Detect and log the incident in the audit trail, with the time it began.
2. Classify the impact category (section 3).
3. Activate the incident lead and communications lead.
4. Contain the impact. Where needed, switch off the affected feature flag or put the portal into read-only mode.
5. Restore service using the runbook in `docs/RUNBOOK-DR.md`. Record each step and its time.
6. Confirm recovery with the smoke checks in `scripts/ops/` and the public smoke tests.
7. Communicate with clients and staff, using approved wording.
8. Hold a review within five business days and record the actions.

## 7. Testing
7.1 Restore a backup into a separate environment at least once every quarter, and record the time it took against the RTO and RPO.
7.2 Run a tabletop exercise of the critical scenario at least once a year.
7.3 Record every test and any gap in the results in the operations log. A target that was not met is a finding, with an owner and a due date.

## 8. Third-party failure
If a critical vendor fails, the incident lead uses the vendor register to find the alternative route, the data location and the contract terms. Where a vendor cannot be restored within its RTO, the incident lead decides on a temporary alternative and records it.

## 9. Review and approval
Approved by: [name, role, date]. Next review: [date].
