const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const r = load('crm-analytics/utm-report.rules');

test('leads are grouped by source and campaign, and totals add up', () => {
  const rows = [
    { source: 'google', campaign: 'spring', status: 'converted', score: 80 },
    { source: 'google', campaign: 'spring', status: 'new', score: 40 },
    { source: 'linkedin', campaign: 'q1', status: 'new', score: 60 },
  ];
  const out = r.utmBreakdown(rows);
  assert.equal(out.reduce((s, l) => s + l.leads, 0), rows.length);
  assert.deepEqual(out[0], { source: 'google', campaign: 'spring', leads: 2, converted: 1, conversionRate: 50, avgScore: 60 });
});

test('leads with no UTM values are reported under (none), not dropped', () => {
  const out = r.utmBreakdown([
    { source: null, campaign: null, status: 'new', score: 10 },
    { source: '  ', campaign: 'x', status: 'new', score: 10 },
  ]);
  assert.equal(out.length, 2);
  assert.ok(out.some((l) => l.source === r.UNATTRIBUTED && l.campaign === r.UNATTRIBUTED));
  assert.ok(out.some((l) => l.source === r.UNATTRIBUTED && l.campaign === 'x'));
});

test('empty input gives an empty report', () => {
  assert.deepEqual(r.utmBreakdown([]), []);
});

test('order is most leads first, then source and campaign', () => {
  const out = r.utmBreakdown([
    { source: 'b', campaign: 'c', status: 'new', score: 0 },
    { source: 'a', campaign: 'z', status: 'new', score: 0 },
    { source: 'a', campaign: 'z', status: 'new', score: 0 },
  ]);
  assert.equal(out[0].source, 'a');
  assert.equal(out[1].source, 'b');
});

test('non-finite scores count as zero rather than producing NaN', () => {
  const [line] = r.utmBreakdown([{ source: 'a', campaign: 'b', status: 'new', score: NaN }]);
  assert.equal(line.avgScore, 0);
});
