#!/usr/bin/env node
/**
 * Usage: node scripts/acceptance/run-acceptance.cjs
 * Runs every command and integration item in checklist.json, reports manual items as needing sign-off,
 * and exits 0 only when all 30 items pass.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { validateChecklist, summarize } = require('./acceptance.rules.cjs');

const root = path.resolve(__dirname, '..', '..');
const checklist = JSON.parse(fs.readFileSync(path.join(__dirname, 'checklist.json'), 'utf8'));
const errors = validateChecklist(checklist);
if (errors.length) {
  console.error('checklist is invalid:\n' + errors.join('\n'));
  process.exit(2);
}

const results = checklist.items.map((item) => {
  const e = item.evidence;
  if (e.kind === 'manual') return { id: item.id, title: item.title, status: 'manual', detail: e.note };
  const missing = (e.env ?? []).filter((name) => !process.env[name]);
  if (missing.length) return { id: item.id, title: item.title, status: 'not_run', detail: `missing ${missing.join(', ')}` };
  const run = spawnSync(e.cmd, { shell: true, cwd: path.join(root, e.cwd ?? '.'), encoding: 'utf8', timeout: 10 * 60 * 1000 });
  return { id: item.id, title: item.title, status: run.status === 0 ? 'pass' : 'fail', detail: run.status === 0 ? e.cmd : `exit ${run.status}: ${e.cmd}` };
});

for (const r of results) console.log(`${String(r.id).padStart(2)}  ${r.status.padEnd(8)} ${r.title}  (${r.detail})`);
const s = summarize(results, checklist.items.length);
console.log(`\nverified ${s.verified}/${s.total}  pass=${s.pass} fail=${s.fail} not_run=${s.not_run} manual=${s.manual}`);
process.exit(s.done ? 0 : 1);
