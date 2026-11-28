// Tenant isolation guard (blueprint section 22). Every table in the schema must carry tenant_id.
// A table can only be added to EXCEPTIONS with a written reason. The list is empty on purpose.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const EXCEPTIONS = {};
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'db', 'schema.ts'), 'utf8');

function tables() {
  const out = [];
  const re = /export const (\w+) = pgTable\('([^']+)', \{/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const start = m.index;
    const next = src.indexOf('export const ', start + 1);
    const block = src.slice(start, next === -1 ? src.length : next);
    out.push({ name: m[2], hasTenant: /tenantId: text\('tenant_id'\)/.test(block) });
  }
  return out;
}

test('the schema declares tables', () => {
  assert.ok(tables().length > 50, 'expected the full schema');
});

test('every table has a tenant_id column, or a documented exception', () => {
  const missing = tables().filter((t) => !t.hasTenant && !(t.name in EXCEPTIONS)).map((t) => t.name);
  assert.deepEqual(missing, []);
});

test('the three messaging tables that once lacked a tenant now carry one', () => {
  const byName = Object.fromEntries(tables().map((t) => [t.name, t.hasTenant]));
  assert.equal(byName.direct_messages, true);
  assert.equal(byName.channels, true);
  assert.equal(byName.internal_meetings, true);
});
