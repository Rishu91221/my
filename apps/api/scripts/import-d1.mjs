// One-time migration from the old Cloudflare D1 database to Postgres (Neon).
//
// 1. Export each table from D1 (run from the old project, with its wrangler config):
//      npx wrangler d1 execute <DB_NAME> --remote --json --command "SELECT * FROM users"
//    Save the output as users.json, and do the same for backup_codes, audit_logs, content, leads.
// 2. Put the files in one folder, then run (from apps/api, with DATABASE_URL set):
//      node scripts/import-d1.mjs ./d1-export
//
// Safe to re-run: rows that already exist are skipped. Leads keep their encrypted values, so
// AES_SECRET_KEY must be the same key the old system used.
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import pg from 'pg';

const dir = process.argv[2];
if (!dir || !existsSync(dir)) { console.error('Usage: node scripts/import-d1.mjs <export-folder>'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required.'); process.exit(1); }

/** Accepts raw arrays or wrangler's --json output ([{ results: [...] }]). */
function load(name) {
  const file = join(dir, `${name}.json`);
  if (!existsSync(file)) return [];
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (Array.isArray(parsed) && parsed[0]?.results) return parsed.flatMap((p) => p.results ?? []);
  return Array.isArray(parsed) ? parsed : [];
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes('sslmode=disable') ? false : { rejectUnauthorized: true },
});

const report = {};

/**
 * Inserts each row unless an identical row already exists. `key(row)` returns the columns that
 * identify a row (for example username for users, or encrypted email plus time for leads), so
 * re-running the import never duplicates data. Errors are not swallowed.
 */
async function copy(table, rows, toRow, identity) {
  let inserted = 0;
  for (const raw of rows) {
    const r = toRow(raw);
    const cols = Object.keys(r);
    const vals = Object.values(r);
    const ident = identity(r);
    const identCols = Object.keys(ident);
    const identVals = Object.values(ident);
    const where = identCols.map((c, i) => `${c} = $${i + 1}`).join(' and ');
    const existing = await pool.query(`select 1 from ${table} where ${where} limit 1`, identVals);
    if (existing.rowCount > 0) continue;
    await pool.query(
      `insert into ${table} (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`,
      vals,
    );
    inserted++;
  }
  report[table] = { read: rows.length, inserted, skipped: rows.length - inserted };
}

try {
  await copy('users', load('users'), (u) => ({
    username: u.username,
    password_hash: u.password_hash,
    role: u.role ?? 'admin',
    totp_secret: u.totp_secret ?? null,
  }), (r) => ({ username: r.username }));

  await copy('backup_codes', load('backup_codes'), (b) => ({
    username: b.username,
    code_hash: b.code_hash,
  }), (r) => ({ username: r.username, code_hash: r.code_hash }));

  await copy('audit_events', load('audit_logs'), (a) => ({
    actor_username: a.username ?? null,
    action: a.action,
    ip_address: a.ip_address ?? null,
    created_at: a.created_at ? new Date(a.created_at + 'Z') : new Date(),
  }), (r) => ({ action: r.action, created_at: r.created_at, actor_username: r.actor_username }));

  await copy('content_entries', load('content'), (c) => ({
    key: c.key,
    data: typeof c.data === 'string' ? c.data : JSON.stringify(c.data),
    updated_at: c.updated_at ? new Date(c.updated_at + 'Z') : new Date(),
  }), (r) => ({ key: r.key }));

  await copy('leads', load('leads'), (l) => ({
    name: l.name,
    email: l.email ?? null,
    phone: l.phone ?? null,
    budget: l.budget ?? null,
    message: l.message ?? null,
    source: null,
    created_at: l.created_at ? new Date(l.created_at + 'Z') : new Date(),
  }), (r) => ({ email: r.email, created_at: r.created_at }));

  console.table(report);
  console.log('Import finished. Check the counts above, then sign in and confirm the content and leads look right.');
} catch (e) {
  console.error('Import failed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
