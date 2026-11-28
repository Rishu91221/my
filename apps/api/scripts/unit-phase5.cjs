/**
 * Unit checks for blueprint section 20 (custom reports).
 * Run: node scripts/unit-phase5.cjs   (needs the devDependency "typescript" from npm ci)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', 'src', relative) + '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  cache.set(file, m);
  const dir = path.dirname(file);
  const req = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(dir, request)));
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const rep = load('reports/reports.rules');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }
const good = { name: 'Q1 leads', metric: 'leads_created', group: 'month', from: '2026-01-01', to: '2026-03-31', compare: true };

check('reports: a valid definition passes and is trimmed', () => {
  const r = rep.validateReport({ ...good, name: '  Q1 leads  ' });
  assert.equal(r.ok, true);
  assert.equal(r.value.name, 'Q1 leads');
});
check('reports: unknown metrics, groups and bad dates are refused', () => {
  assert.equal(rep.validateReport({ ...good, metric: 'revenue; drop table' }).ok, false);
  assert.equal(rep.validateReport({ ...good, group: 'week' }).ok, false);
  assert.equal(rep.validateReport({ ...good, from: '2026-02-30' }).ok, false, 'impossible date');
  assert.equal(rep.validateReport({ ...good, from: '01/01/2026' }).ok, false);
  assert.equal(rep.validateReport({ ...good, from: '2026-04-01' }).ok, false, 'from after to');
  assert.equal(rep.validateReport({ ...good, compare: 'yes' }).ok, false);
});
check('reports: range and daily-grouping limits', () => {
  assert.equal(rep.validateReport({ ...good, from: '2024-01-01', to: '2026-12-31' }).ok, false, 'too long');
  assert.equal(rep.validateReport({ ...good, group: 'day', from: '2025-01-01', to: '2026-12-31' }).ok, false, 'too many days to group daily');
  assert.equal(rep.validateReport({ ...good, group: 'day', from: '2026-01-01', to: '2026-01-31' }).ok, true);
});
check('reports: previous period is the equal-length range just before', () => {
  assert.deepEqual(rep.previousPeriod('2026-02-01', '2026-02-28'), { from: '2026-01-04', to: '2026-01-31' });
  assert.equal(rep.spanDays('2026-02-01', '2026-02-28'), 28);
});
check('reports: percentage change is rounded and null against zero', () => {
  assert.equal(rep.percentChange(150, 100), 50);
  assert.equal(rep.percentChange(1, 3), -66.7);
  assert.equal(rep.percentChange(5, 0), null);
});
check('reports: month and day bucket formats', () => {
  assert.equal(rep.bucketFormat('month'), 'YYYY-MM');
  assert.equal(rep.bucketFormat('day'), 'YYYY-MM-DD');
});

console.log(`\n${passed} checks passed`);
