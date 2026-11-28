const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

// Runs the ratchet. A new unscoped tenant query anywhere in src fails this test.
test('the tenant ratchet holds: no file has more unscoped queries than its allowance', () => {
  const script = path.resolve(__dirname, '..', '..', '..', 'scripts', 'tenant-audit.cjs');
  const out = execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
  assert.match(out, /tenant check passed/);
});
