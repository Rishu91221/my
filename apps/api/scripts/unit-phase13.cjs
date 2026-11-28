/**
 * Unit checks for blueprint section 30 (performance telemetry) and section 22 (audit before and after values).
 * Run: node scripts/unit-phase13.cjs   (uses the "typescript" package to read the TS sources)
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

const t = load('telemetry/telemetry.rules');
const a = load('common/audit-values.rules');
const { LatencyStore } = load('telemetry/latency.store');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

check('rating bands follow the published thresholds', () => {
  assert.equal(t.rate('LCP', 2500), 'good');
  assert.equal(t.rate('LCP', 2501), 'needs-improvement');
  assert.equal(t.rate('LCP', 4000), 'needs-improvement');
  assert.equal(t.rate('LCP', 4001), 'poor');
  assert.equal(t.rate('INP', 200), 'good');
  assert.equal(t.rate('CLS', 0.25), 'needs-improvement');
  assert.equal(t.rate('CLS', 0.26), 'poor');
});

check('nearest-rank percentile, and null for no data', () => {
  assert.equal(t.percentile([], 0.75), null);
  assert.equal(t.percentile([10, 20, 30, 40], 0.5), 20);
  assert.equal(t.percentile([10, 20, 30, 40], 0.75), 30);
  assert.equal(t.percentile([10, 20, 30, 40], 0.95), 40);
  assert.equal(t.percentile([5], 0.95), 5);
});

check('budget status uses the blueprint targets and has none for other metrics', () => {
  assert.equal(t.budgetStatus('LCP', 2400), 'within');
  assert.equal(t.budgetStatus('INP', 260), 'over');
  assert.equal(t.budgetStatus('CLS', 0.1), 'within');
  assert.equal(t.budgetStatus('FCP', 900), null);
  assert.equal(t.budgetStatus('LCP', null), null);
});

check('paths keep only the path: no query, fragment, protocol-relative or control characters', () => {
  assert.equal(t.normalisePath('/services/web?token=abc#x'), '/services/web');
  assert.equal(t.normalisePath('//evil.example/x'), null);
  assert.equal(t.normalisePath('https://example.com/x'), null);
  assert.equal(t.normalisePath('/a\u0007b'), null);
  assert.equal(t.normalisePath('/a//b'), '/a/b');
  assert.equal(t.normalisePath('/' + 'x'.repeat(200)), null);
  assert.equal(t.normalisePath(42), null);
});

check('vitals beacon validation rejects unknown metrics and implausible values', () => {
  assert.equal(t.validateVital({ metric: 'XYZ', value: 1, path: '/' }).ok, false);
  assert.equal(t.validateVital({ metric: 'LCP', value: -1, path: '/' }).ok, false);
  assert.equal(t.validateVital({ metric: 'LCP', value: 1e9, path: '/' }).ok, false);
  assert.equal(t.validateVital({ metric: 'CLS', value: 11, path: '/' }).ok, false);
  assert.equal(t.validateVital({ metric: 'LCP', value: NaN, path: '/' }).ok, false);
  assert.equal(t.validateVital({ metric: 'LCP', value: '2500', path: '/' }).ok, false);
  assert.equal(t.validateVital(null).ok, false);
});

check('valid beacon is stored with its rating; CLS keeps four decimals, others whole milliseconds', () => {
  const lcp = t.validateVital({ metric: 'LCP', value: 2499.6, path: '/services?x=1' });
  assert.deepEqual(lcp, { ok: true, value: { metric: 'LCP', value: 2500, path: '/services', rating: 'good' } });
  const cls = t.validateVital({ metric: 'CLS', value: 0.123456, path: '/' });
  assert.equal(cls.ok && cls.value.value, 0.1235);
  assert.equal(cls.ok && cls.value.rating, 'needs-improvement');
});

check('summary window falls back to 7 days and is capped at 90', () => {
  assert.equal(t.clampWindowDays(undefined), 7);
  assert.equal(t.clampWindowDays('abc'), 7);
  assert.equal(t.clampWindowDays('0'), 7);
  assert.equal(t.clampWindowDays('30'), 30);
  assert.equal(t.clampWindowDays('500'), 90);
  assert.equal(t.clampWindowDays('2.5'), 7);
});

check('latency store keeps the newest samples only, and reports percentiles per route', () => {
  const store = new LatencyStore();
  for (let i = 1; i <= LatencyStore.CAP_PER_ROUTE + 100; i += 1) store.record('GET /v1/x', i);
  const [row] = store.summary();
  assert.equal(row.route, 'GET /v1/x');
  assert.equal(row.samples, LatencyStore.CAP_PER_ROUTE);
  assert.equal(row.p50 > 100, true, 'oldest samples were dropped');
  store.record('GET /v1/x', Number.NaN);
  assert.equal(store.summary()[0].samples, LatencyStore.CAP_PER_ROUTE, 'NaN is ignored');
});

check('latency store folds new routes into one bucket once the map is full', () => {
  const store = new LatencyStore();
  for (let i = 0; i < LatencyStore.MAX_ROUTES; i += 1) store.record(`GET /r${i}`, 1);
  store.record('GET /new-1', 1);
  store.record('GET /new-2', 1);
  const names = store.summary().map((r) => r.route);
  assert.equal(names.includes('GET /new-1'), false);
  assert.equal(store.summary().find((r) => r.route === 'other').samples, 2);
});

check('audit values pick only the changed keys and record removals as null', () => {
  const v = a.pickChanged({ hero: 'old', nav: 1 }, { hero: 'new' }, ['hero', 'nav']);
  assert.deepEqual(v, { before: { hero: 'old', nav: 1 }, after: { hero: 'new', nav: null } });
  assert.deepEqual(a.pickChanged(null, { hero: 'x' }, ['hero']), { before: { hero: null }, after: { hero: 'x' } });
});

check('a value over the audit cap is replaced by a marked preview', () => {
  const big = 'x'.repeat(a.MAX_AUDIT_VALUE_BYTES + 10);
  const out = a.boundedValue(big);
  assert.equal(out.truncated, true);
  assert.equal(out.preview.length, 500);
  assert.equal(a.boundedValue({ small: true }).small, true);
});

console.log(`\n${passed} checks passed`);
