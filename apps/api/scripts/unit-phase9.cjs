/**
 * Unit checks for session 19: per-project budgets.
 * Run: node scripts/unit-phase9.cjs   (needs the devDependency "typescript" from npm ci)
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

const { validateBudgetLines, summarizeBudget } = load('budgets/budgets.rules');
let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

check('valid lines pass and keep their order', () => {
  const r = validateBudgetLines([{ category: 'software', amountMinor: 500000 }, { category: 'travel', amountMinor: 0 }]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.map((l) => l.category), ['software', 'travel']);
});

check('unknown category, duplicate category and non-list input are refused', () => {
  assert.equal(validateBudgetLines([{ category: 'yachts', amountMinor: 1 }]).ok, false);
  assert.equal(validateBudgetLines([{ category: 'travel', amountMinor: 1 }, { category: 'travel', amountMinor: 2 }]).ok, false);
  assert.equal(validateBudgetLines({ category: 'travel', amountMinor: 1 }).ok, false);
});

check('amounts must be whole, non-negative, safe paise under the ceiling', () => {
  for (const bad of [-1, 1.5, '100', null, Number.MAX_SAFE_INTEGER + 2, 100_000_000_001]) {
    assert.equal(validateBudgetLines([{ category: 'office', amountMinor: bad }]).ok, false, `accepted ${bad}`);
  }
});

check('an empty list is a valid budget that clears the project', () => {
  assert.deepEqual(validateBudgetLines([]), { ok: true, value: [] });
});

check('more lines than there are categories is refused', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ category: 'other', amountMinor: i }));
  assert.equal(validateBudgetLines(many).ok, false);
});

check('summary: percent used, remaining and overspend per category', () => {
  const s = summarizeBudget(
    [{ category: 'software', amountMinor: 10000 }, { category: 'travel', amountMinor: 5000 }],
    { software: 2500, travel: 6000 },
  );
  const sw = s.rows.find((r) => r.category === 'software');
  const tr = s.rows.find((r) => r.category === 'travel');
  assert.equal(sw.percentUsed, 25);
  assert.equal(sw.remainingMinor, 7500);
  assert.equal(sw.overspent, false);
  assert.equal(tr.percentUsed, 120);
  assert.equal(tr.remainingMinor, -1000);
  assert.equal(tr.overspent, true);
});

check('spend in a category with no budget is overspent with no percentage', () => {
  const s = summarizeBudget([], { hosting: 900 });
  assert.equal(s.rows.length, 1);
  assert.equal(s.rows[0].budgetMinor, 0);
  assert.equal(s.rows[0].percentUsed, null);
  assert.equal(s.rows[0].overspent, true);
  assert.equal(s.overspent, true);
});

check('totals add up across rows and the project flag reflects any overspend', () => {
  const s = summarizeBudget(
    [{ category: 'software', amountMinor: 10000 }, { category: 'office', amountMinor: 3000 }],
    { software: 4000, office: 1000 },
  );
  assert.equal(s.totalBudgetMinor, 13000);
  assert.equal(s.totalSpentMinor, 5000);
  assert.equal(s.totalRemainingMinor, 8000);
  assert.equal(s.overspent, false);
});

check('categories with neither budget nor spend are left out', () => {
  const s = summarizeBudget([{ category: 'software', amountMinor: 100 }], {});
  assert.deepEqual(s.rows.map((r) => r.category), ['software']);
});

console.log(`\n${passed} checks passed`);
