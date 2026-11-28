const { test } = require('node:test');
const assert = require('node:assert/strict');
const { p75, evaluateVitals, overallStatus } = require('./vitals.rules.cjs');

const many = (metric, values) => values.map((value) => ({ metric, value }));

test('p75 uses nearest rank', () => {
  assert.equal(p75([1, 2, 3, 4]), 3);
  assert.equal(p75([10]), 10);
  assert.equal(p75([]), null);
});

test('LCP at exactly 2500 ms passes, above fails', () => {
  const ok = evaluateVitals(many('LCP', Array(40).fill(2500)));
  assert.equal(ok.LCP.status, 'pass');
  const bad = evaluateVitals(many('LCP', Array(40).fill(2501)));
  assert.equal(bad.LCP.status, 'fail');
});

test('INP must be strictly under 200 ms', () => {
  assert.equal(evaluateVitals(many('INP', Array(40).fill(200))).INP.status, 'fail');
  assert.equal(evaluateVitals(many('INP', Array(40).fill(199))).INP.status, 'pass');
});

test('CLS at 0.1 passes', () => {
  assert.equal(evaluateVitals(many('CLS', Array(40).fill(0.1))).CLS.status, 'pass');
});

test('a single slow outlier does not move p75', () => {
  const values = [...Array(39).fill(1000), 9000];
  assert.equal(evaluateVitals(many('LCP', values)).LCP.p75, 1000);
});

test('too few samples is insufficient, never a pass', () => {
  const r = evaluateVitals(many('LCP', Array(5).fill(100)));
  assert.equal(r.LCP.status, 'insufficient');
  assert.equal(overallStatus(r), 'insufficient');
});

test('bad rows are ignored, not counted', () => {
  const rows = [...many('CLS', Array(30).fill(0.05)), { metric: 'CLS', value: -1 }, { metric: 'CLS', value: NaN }, { metric: 'FID', value: 5 }];
  const r = evaluateVitals(rows);
  assert.equal(r.CLS.samples, 30);
});

test('a missing metric makes the overall result insufficient, not pass', () => {
  const r = evaluateVitals([...many('LCP', Array(40).fill(1000)), ...many('INP', Array(40).fill(50))]);
  assert.equal(overallStatus(r), 'insufficient');
});

test('any breach makes the overall result fail', () => {
  const rows = [...many('LCP', Array(40).fill(3000)), ...many('INP', Array(40).fill(50)), ...many('CLS', Array(40).fill(0))];
  assert.equal(overallStatus(evaluateVitals(rows)), 'fail');
});
