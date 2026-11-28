/**
 * Section 22: tenant isolation over HTTP, against a running API with two real admin sessions.
 *
 * Environment (all three are required, otherwise every check is skipped):
 *   INTEGRATION_API_URL          e.g. http://localhost:4000/v1
 *   INTEGRATION_TENANT_A_COOKIE  value of the admin_session cookie for tenant A
 *   INTEGRATION_TENANT_B_COOKIE  value of the admin_session cookie for tenant B
 *
 * Use two dedicated test tenants. The test creates one contact in tenant A and never deletes it.
 * A positive control runs first, so a passing "not found" in tenant B cannot come from a broken search.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

const BASE = process.env.INTEGRATION_API_URL;
const COOKIE_A = process.env.INTEGRATION_TENANT_A_COOKIE;
const COOKIE_B = process.env.INTEGRATION_TENANT_B_COOKIE;
const skip = BASE && COOKIE_A && COOKIE_B ? false : 'INTEGRATION_API_URL and both tenant cookies are required';

const call = (path, { cookie, ...init } = {}) =>
  fetch(BASE + path, {
    redirect: 'manual',
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: `admin_session=${cookie}` } : {}),
      ...(init.method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(init.method) ? { Origin: process.env.INTEGRATION_ORIGIN ?? 'http://localhost:3000' } : {}),
      ...(init.headers ?? {}),
    },
  });

const probeName = `Xtenant Probe ${randomBytes(4).toString('hex')}`;
const probeEmail = `xtenant-${randomBytes(4).toString('hex')}@example.com`;
let contactId = null;

test('tenant A can create a contact and find it by name (positive control)', { skip }, async () => {
  const created = await call('/admin/crm/contacts', {
    method: 'POST',
    cookie: COOKIE_A,
    body: JSON.stringify({ name: probeName, email: probeEmail }),
  });
  assert.ok([200, 201].includes(created.status), `create returned ${created.status}`);
  const body = await created.json();
  assert.ok(Number.isInteger(body.id), 'create response has no numeric id');
  contactId = body.id;

  const found = await call(`/admin/search?q=${encodeURIComponent(probeName)}`, { cookie: COOKIE_A });
  assert.equal(found.status, 200);
  assert.ok((await found.text()).includes(probeName), 'tenant A cannot find its own contact');
});

test('tenant B search does not return tenant A records', { skip }, async () => {
  const r = await call(`/admin/search?q=${encodeURIComponent(probeName)}`, { cookie: COOKIE_B });
  assert.equal(r.status, 200);
  const body = await r.json();
  const returned = JSON.stringify(body.groups).includes(probeName);
  assert.ok(!returned, 'tenant B found tenant A contact by name');
});

test('tenant B cannot read tenant A contact by id', { skip }, async () => {
  assert.ok(contactId, 'positive control did not create a contact');
  const r = await call(`/admin/crm/contacts/${contactId}`, { cookie: COOKIE_B });
  assert.notEqual(r.status, 200, 'tenant B read tenant A contact by id');
  assert.ok(!(await r.text()).includes(probeName), 'tenant B response contains tenant A contact name');
});

test('tenant A contact is still readable by tenant A (no false isolation)', { skip }, async () => {
  const r = await call(`/admin/crm/contacts/${contactId}`, { cookie: COOKIE_A });
  assert.equal(r.status, 200);
});

test('anonymous callers cannot read contacts by id', { skip }, async () => {
  const r = await call(`/admin/crm/contacts/${contactId ?? 1}`);
  assert.ok([401, 403].includes(r.status), `anonymous read returned ${r.status}`);
});
