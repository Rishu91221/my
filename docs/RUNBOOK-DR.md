# Disaster recovery runbook

**Targets.** Recovery point objective (RPO): at most 24 hours of data lost, because a database dump runs daily. Neon's point-in-time restore narrows this when it is available on the plan in use. Recovery time objective (RTO): service back within 4 hours of a decision to restore.

**What is covered.** The Postgres database (Neon) holds everything: contacts, sales, projects, documents metadata, audit trail, consents. Object storage (Cloudflare R2) holds uploaded images and documents, and is protected by R2's own durability plus a bucket lifecycle rule. Code lives in GitHub. Secrets live in the Render dashboard and must be kept in a password manager, not in the repository.

## Routine

1. **Daily dump.** Run `scripts/ops/backup-db.sh` on a schedule (a GitHub Actions cron or a Render cron job) with `DATABASE_URL` and `BACKUP_S3_URI` set. A dump that fails `pg_restore --list` fails the job.
2. **Retention.** Keep 30 daily dumps and 12 monthly dumps. Set this as an R2 lifecycle rule on the backup prefix.
3. **Quarterly restore test.** Restore the newest dump into an empty database with `scripts/ops/restore-db.sh`, then run the health check and the end-to-end script (`apps/api/scripts/e2e-crm-sales-portal.cjs`) against it. Record the date, the duration and the result in the table at the end of this file.

## Restoring the database

1. Stop writes: scale `nova-api` to zero instances on Render, or set `maintenance` in the web app.
2. Choose the source: the Neon point-in-time restore for a recent problem, or the newest verified dump for anything older.
3. For a dump: download it and its `.sha256` file, then run
   `TARGET_DATABASE_URL=... CONFIRM_RESTORE=yes scripts/ops/restore-db.sh nova-<stamp>.dump`.
   The script refuses to run without the confirmation or when the checksum does not match.
4. Run the migrations that are newer than the dump (`npm run db:migrate` in `apps/api`).
5. Start `nova-api`, check `/v1/health/db`, then run the critical journey checks: a public enquiry, an admin login with 2FA, and a client portal login.
6. Reopen traffic and tell the team the time of the restore and the data window that was lost.

## Restoring the service

- **API or web down, database fine:** redeploy the last good commit on Render. The Dockerfiles in `apps/api` and `apps/web` build the same images locally for a comparison.
- **Region outage at Render:** the containers can run on any host that runs Docker. Point `API_INTERNAL_URL` at the new API address and update the DNS record for the API. Keep the DNS TTL low (300 seconds).
- **Redis unavailable:** the cache fails open, so content is read from the database. No action is needed beyond restoring Redis for speed.

## Secrets

Rotate `AES_SECRET_KEY` only with a planned data migration, because encrypted leads and contacts depend on it. Rotate `JWT_SECRET` on suspected compromise, which signs out every admin session. Rotate payment, WhatsApp, Microsoft and GitHub credentials on any suspected leak, in the provider's console first and then in Render.

## Restore test log

| Date | Dump used | Restore time | Journey checks | By |
|------|-----------|--------------|----------------|----|
|      |           |              |                |    |
