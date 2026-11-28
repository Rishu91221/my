const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const r = load('marketing/referral.rules');

test('a referral code is stable for a referrer, differs between referrers and checks correctly', () => {
  const a = r.referralCode('secret-1', 'user-7');
  assert.equal(a, r.referralCode('secret-1', 'user-7'));
  assert.notEqual(a, r.referralCode('secret-1', 'user-8'));
  assert.equal(a.length, 8);
  assert.equal(r.verifyReferralCode('secret-1', 'user-7', a.toLowerCase()), true);
  assert.equal(r.verifyReferralCode('secret-1', 'user-8', a), false);
  assert.equal(r.verifyReferralCode('other-secret', 'user-7', a), false);
});

test('attribution splits credit evenly across distinct sources', () => {
  const credit = r.creditEvenly([
    { source: 'google', at: new Date() },
    { source: 'google', at: new Date() },
    { source: 'referral', at: new Date() },
  ]);
  assert.deepEqual(credit, { google: 50, referral: 50 });
  assert.deepEqual(r.creditEvenly([]), {});
});

test('cleanReferralCode accepts only eight upper-case letters and digits', () => {
  assert.equal(r.cleanReferralCode(' ab12cd34 '), 'AB12CD34');
  assert.equal(r.cleanReferralCode('AB-12CD3'), null);
  assert.equal(r.cleanReferralCode('<script>'), null);
  assert.equal(r.cleanReferralCode(42), null);
});

test('referral codes are always valid public codes', () => {
  for (let i = 0; i < 200; i++) {
    assert.match(r.referralCode('secret', 'id' + i), /^[A-Z0-9]{8}$/);
  }
});

test('the referral report counts leads per contact and sorts the best referrers first', () => {
  const alice = r.referralCode('s', '1');
  const bob = r.referralCode('s', '2');
  const rows = r.referralReport(
    [{ id: 2, name: 'Bob' }, { id: 1, name: 'Alice' }],
    's',
    [alice, alice, bob === alice ? null : bob, null, 'ZZZZZZZZ'],
  );
  assert.equal(rows[0].name, 'Alice');
  assert.equal(rows[0].referredLeads, 2);
  assert.equal(rows[1].referredLeads, 1);
  assert.equal(rows[0].code, alice);
});
