const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const a = load('crm-analytics/crm-analytics.rules');

const row = (o) => ({ stage: 'new', valueMinor: 0, currency: 'INR', owner: null, lostReason: null, industry: null, ...o });

test('forecast weights each open stage and keeps won and open separate', () => {
  const r = a.forecast([
    row({ stage: 'new', valueMinor: 1000 }),
    row({ stage: 'proposal', valueMinor: 2000 }),
    row({ stage: 'won', valueMinor: 5000 }),
    row({ stage: 'lost', valueMinor: 9000 }),
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].pipeline, 3000);
  assert.equal(r[0].weighted, Math.round(1000 * 0.1) + Math.round(2000 * 0.5));
  assert.equal(r[0].won, 5000);
  assert.equal(r[0].openCount, 2);
});

test('forecast never adds different currencies together', () => {
  const r = a.forecast([row({ valueMinor: 100, currency: 'INR' }), row({ valueMinor: 100, currency: 'USD' })]);
  assert.equal(r.length, 2);
  assert.deepEqual(r.map((x) => x.currency), ['INR', 'USD']);
});

test('lost analysis groups by reason, counts shares, and marks unrecorded reasons', () => {
  const r = a.lostAnalysis([
    row({ stage: 'lost', valueMinor: 500, lostReason: 'Price' }),
    row({ stage: 'lost', valueMinor: 1500, lostReason: 'Price' }),
    row({ stage: 'lost', valueMinor: 200 }),
    row({ stage: 'won', valueMinor: 9999 }),
  ]);
  assert.equal(r[0].reason, 'Price');
  assert.equal(r[0].count, 2);
  assert.equal(r[0].valueMinor, 2000);
  assert.ok(Math.abs(r[0].share - 2 / 3) < 1e-9);
  assert.equal(r.find((x) => x.reason === 'Not recorded').count, 1);
});

test('segments group open and won value by industry and skip lost deals', () => {
  const r = a.segments([
    row({ stage: 'new', valueMinor: 300, industry: 'Retail' }),
    row({ stage: 'won', valueMinor: 700, industry: 'Retail' }),
    row({ stage: 'new', valueMinor: 100 }),
    row({ stage: 'lost', valueMinor: 999, industry: 'Retail' }),
  ]);
  const retail = r.find((x) => x.industry === 'Retail');
  assert.equal(retail.openValueMinor, 300);
  assert.equal(retail.wonValueMinor, 700);
  assert.equal(retail.wonCount, 1);
  assert.ok(r.find((x) => x.industry === 'Unassigned'));
});

test('proposal status counts quotes only for open opportunities', () => {
  const open = new Set([1, 2]);
  const r = a.proposalStatus(
    [
      { opportunityId: 1, status: 'sent' },
      { opportunityId: 2, status: 'draft' },
      { opportunityId: 2, status: 'sent' },
      { opportunityId: 3, status: 'accepted' },
      { opportunityId: null, status: 'draft' },
    ],
    open,
  );
  assert.deepEqual(r, { sent: 2, draft: 1 });
});

test('money that is not a safe integer is treated as zero rather than guessed', () => {
  assert.equal(a.toMinor(12345), 12345);
  assert.equal(a.toMinor('abc'), 0);
  assert.equal(a.toMinor(1.5), 0);
});
