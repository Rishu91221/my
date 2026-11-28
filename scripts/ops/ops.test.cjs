/**
 * Section 23: backup and restore safety checks that run with no database.
 * They prove the guards refuse dangerous runs. They do not prove a real restore works: that is the
 * quarterly restore test in docs/RUNBOOK-DR.md, and it stays unverified until someone records one.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const dir = __dirname;
const runbook = fs.readFileSync(path.resolve(dir, '..', '..', 'docs', 'RUNBOOK-DR.md'), 'utf8');
const run = (script, args = [], env = {}) =>
  spawnSync('bash', [path.join(dir, script), ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });

test('both scripts parse under bash -n', () => {
  for (const s of ['backup-db.sh', 'restore-db.sh']) {
    const r = spawnSync('bash', ['-n', path.join(dir, s)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${s}: ${r.stderr}`);
  }
});

test('backup refuses to run without DATABASE_URL', () => {
  const r = run('backup-db.sh');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /DATABASE_URL is required/);
});

test('restore refuses without an explicit confirmation, even with a target', () => {
  const r = run('restore-db.sh', ['nova.dump'], { TARGET_DATABASE_URL: 'postgres://x' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Refusing to restore/);
});

test('restore refuses without a target database', () => {
  const r = run('restore-db.sh', ['nova.dump'], { CONFIRM_RESTORE: 'yes' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /TARGET_DATABASE_URL is required/);
});

test('restore refuses a dump with no checksum file', () => {
  const tmp = fs.mkdtempSync('/tmp/restore-');
  const dump = path.join(tmp, 'nova.dump');
  fs.writeFileSync(dump, 'not really a dump');
  const r = run('restore-db.sh', [dump], { TARGET_DATABASE_URL: 'postgres://x', CONFIRM_RESTORE: 'yes' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Missing checksum file/);
});

test('restore refuses a dump whose checksum does not match', () => {
  const tmp = fs.mkdtempSync('/tmp/restore-');
  const dump = path.join(tmp, 'nova.dump');
  fs.writeFileSync(dump, 'original');
  fs.writeFileSync(`${dump}.sha256`, `${'0'.repeat(64)}  ${dump}\n`);
  const r = run('restore-db.sh', [dump], { TARGET_DATABASE_URL: 'postgres://x', CONFIRM_RESTORE: 'yes' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Checksum does not match/);
});

test('the runbook states the RPO and RTO the scripts are built around', () => {
  assert.match(runbook, /at most 24 hours of data lost/);
  assert.match(runbook, /back within 4 hours/);
  assert.match(runbook, /backup-db\.sh/);
  assert.match(runbook, /restore-db\.sh/);
});
