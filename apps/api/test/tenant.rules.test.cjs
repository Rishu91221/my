const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const t = load('common/tenant.rules');

test('a session with a valid tenant resolves to that tenant', () => {
  assert.deepEqual(t.resolveTenant({ tenantId: 'acme-co' }), { ok: true, tenantId: 'acme-co' });
});

test('a legacy session with no tenant is placed in the default tenant', () => {
  assert.deepEqual(t.resolveTenant({}), { ok: true, tenantId: t.DEFAULT_TENANT_ID });
  assert.deepEqual(t.resolveTenant({ tenantId: null }), { ok: true, tenantId: t.DEFAULT_TENANT_ID });
});

test('a missing session is refused', () => {
  assert.equal(t.resolveTenant(null).ok, false);
  assert.equal(t.resolveTenant(undefined).ok, false);
});

test('an invalid tenant on the session is refused', () => {
  for (const bad of ['', 'A', 'acme corp', '../x', 'x'.repeat(60), 42]) {
    assert.equal(t.resolveTenant({ tenantId: bad }).ok, false, String(bad));
  }
});

test('sameTenant requires two valid, identical ids', () => {
  assert.equal(t.sameTenant('acme-co', 'acme-co'), true);
  assert.equal(t.sameTenant('acme-co', 'other-co'), false);
  assert.equal(t.sameTenant(undefined, undefined), false);
  assert.equal(t.sameTenant('acme-co', null), false);
});
