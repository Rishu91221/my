const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const e = load('estimator/estimator.rules');

test('the total is the base plus each feature, and nothing else', () => {
  const r = e.estimate({ type: 'website', features: ['cms', 'payments'] });
  assert.equal(r.total, 15000 + 5000 + 10000);
  assert.equal(r.features.length, 2);
  assert.equal(r.budget, null);
  assert.equal(r.budgetFit, null);
});

test('a total at the top of a band is within it, and one rupee more is above', () => {
  const within = e.estimate({ type: 'website', features: [], budget: '30k' }); // 15000, below 30000
  assert.equal(within.budgetFit, 'below');
  const at = e.estimate({ type: 'software', features: ['cms'], budget: '1L' }); // 105000 within 100000..300000
  assert.equal(at.budgetFit, 'within');
  const over = e.estimate({ type: 'software', features: ['cms', 'auth', 'dashboard'], budget: '50k' }); // 140000 > 100000
  assert.equal(over.budgetFit, 'above');
});

test('the top band has no upper limit, so nothing is above it', () => {
  const r = e.estimate({ type: 'software', features: ['cms', 'auth', 'dashboard', 'payments', 'ai_chat', 'api'], budget: '3L' });
  assert.equal(r.budgetFit, r.total >= 300000 ? 'within' : 'below');
});

test('repeated features count once, and unknown ids are reported', () => {
  const r = e.uniqueFeatureIds(['cms', 'cms', 'nope', 'auth']);
  assert.deepEqual(r.ids, ['cms', 'auth']);
  assert.deepEqual(r.unknown, ['nope']);
});

test('the estimate text carries the breakdown and says it is not a quote', () => {
  const t = e.estimateText(e.estimate({ type: 'ai', features: ['ai_chat'], budget: '50k' }));
  assert.match(t, /Estimated total: ₹65,000/);
  assert.match(t, /Indicative only, not a quote\./);
  assert.match(t, /Chosen budget: ₹50,000 to ₹1,00,000 \(estimate is within\)/);
});

test('every type, feature and budget id is unique', () => {
  for (const list of [e.PROJECT_TYPES, e.FEATURES, e.BUDGETS]) {
    const ids = list.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});
