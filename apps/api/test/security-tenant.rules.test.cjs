/**
 * Section 22 regression guard: every query on the audit and session tables in the security service must be
 * scoped by tenant. A query that drops the filter would show one tenant's records to another tenant's admin.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-ts.cjs');
const login = load('security/login-activity.rules');

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'security', 'security.service.ts'), 'utf8');

test('every method that queries the audit or session table filters that table by tenant', () => {
  // Split the service into methods. A method is the text from one "  async " or "  private async " to the next.
  const methods = src.split(/\n(?=  (?:private )?async \w+\()/).filter((chunk) => /^  (?:private )?async \w+\(/.test(chunk));
  let queried = 0;
  for (const body of methods) {
    for (const table of ['auditEvents', 'sessions']) {
      const touches = new RegExp(`\\.(from|delete|update)\\(${table}\\)`).test(body);
      if (!touches) continue;
      queried++;
      const name = (body.match(/async (\w+)\(/) || [])[1];
      assert.ok(body.includes(`${table}.tenantId`), `method ${name} queries ${table} without a tenant filter`);
    }
  }
  assert.equal(queried, 5, `expected 5 method-level queries on audit or session tables, found ${queried}`);
});

test('the security controller passes the request tenant to every security call', () => {
  const ctrl = fs.readFileSync(path.join(__dirname, '..', 'src', 'security', 'security.controller.ts'), 'utf8');
  const calls = [...ctrl.matchAll(/this\.security\.(\w+)\(/g)].map((m) => m[1]);
  assert.ok(calls.length >= 6);
  const tenantCalls = [...ctrl.matchAll(/this\.security\.(\w+)\(\s*(?:\{\s*tenantId: )?requestTenant\(/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(calls)].sort(), [...new Set(tenantCalls)].sort());
});

test('login actions are exactly the three audit names the auth service writes', () => {
  assert.deepEqual([...login.LOGIN_ACTIONS], ['Login Success', 'Login Failed', 'Logout']);
  const auth = fs.readFileSync(path.join(__dirname, '..', 'src', 'auth', 'auth.service.ts'), 'utf8');
  for (const action of login.LOGIN_ACTIONS) assert.ok(auth.includes(`'${action}'`), `auth service does not write ${action}`);
});

test('the login limit is 1 to 200 and defaults to 50', () => {
  assert.equal(login.clampLoginLimit(undefined), 50);
  assert.equal(login.clampLoginLimit('abc'), 50);
  assert.equal(login.clampLoginLimit('0'), 1);
  assert.equal(login.clampLoginLimit('500'), 200);
  assert.equal(login.clampLoginLimit('25'), 25);
});
