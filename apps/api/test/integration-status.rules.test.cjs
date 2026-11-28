// Integration readiness (blueprint section 21). Names only, never values.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const r = load('integrations/status/integration-status.rules');
const DEF = { id: 'x', name: 'X', required: ['A_KEY', 'B_KEY'], optional: ['C_OPT'], note: '' };

test('an integration is ready only when every required setting is set', () => {
  assert.equal(r.integrationStatus(DEF, { A_KEY: '1', B_KEY: '2' }).ready, true);
  assert.equal(r.integrationStatus(DEF, { A_KEY: '1' }).ready, false);
});

test('a blank or whitespace setting counts as missing', () => {
  const s = r.integrationStatus(DEF, { A_KEY: '  ', B_KEY: '2' });
  assert.equal(s.ready, false);
  assert.deepEqual(s.missingRequired, ['A_KEY']);
});

test('missing names are reported, and no value ever appears in the result', () => {
  const secret = 'super-secret-value-123';
  const s = r.integrationStatus(DEF, { A_KEY: secret });
  assert.deepEqual(s.missingRequired, ['B_KEY']);
  assert.equal(JSON.stringify(s).includes(secret), false);
});

test('optional settings never block readiness', () => {
  const s = r.integrationStatus(DEF, { A_KEY: '1', B_KEY: '2' });
  assert.equal(s.ready, true);
  assert.deepEqual(s.missingOptional, ['C_OPT']);
});

test('every registered integration has a name, a note and at least one required setting or none by design', () => {
  for (const d of r.INTEGRATIONS) {
    assert.ok(d.name.length > 0, d.id);
    assert.ok(d.note.length > 0, d.id);
    assert.ok(Array.isArray(d.required), d.id);
  }
  const ids = r.INTEGRATIONS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
});

test('the registry names the settings from the environment example file', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const example = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');
  const known = new Set(r.knownSettingNames());
  for (const key of ['RESEND_API_KEY', 'RAZORPAY_KEY_SECRET', 'GITHUB_TOKEN', 'OAUTH_GOOGLE_CLIENT_SECRET', 'TELEGRAM_BOT_TOKEN']) {
    assert.match(example, new RegExp('^' + key + '=', 'm'));
    assert.ok(known.has(key), key + ' is in the registry');
  }
});
