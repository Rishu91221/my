/**
 * Unit checks for blueprint section 8 (client roles). Pure rules only.
 * Run: node scripts/unit-phase6.cjs   (needs the devDependency "typescript" from npm ci)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', 'src', relative) + '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  cache.set(file, m);
  const req = (request) => (request.startsWith('.') ? load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(path.dirname(file), request))) : require(request));
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const roles = load('portal/client-roles.rules');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }

check('client roles: owners may do everything', () => {
  assert.equal(roles.canPerform('owner', 'commercial'), true);
  assert.equal(roles.canPerform('owner', 'approve'), true);
  assert.equal(roles.canPerform('owner', 'message'), true);
});
check('client roles: members approve and message but cannot accept quotes', () => {
  assert.equal(roles.canPerform('member', 'approve'), true);
  assert.equal(roles.canPerform('member', 'message'), true);
  assert.equal(roles.canPerform('member', 'commercial'), false);
});
check('client roles: viewers can change nothing', () => {
  for (const p of roles.PERMISSIONS) assert.equal(roles.canPerform('viewer', p), false, p);
});
check('client roles: unknown or missing roles are denied', () => {
  assert.equal(roles.canPerform('admin', 'approve'), false);
  assert.equal(roles.canPerform('', 'message'), false);
  assert.equal(roles.canPerform('constructor', 'message'), false);
});

console.log(`\n${passed} checks passed`);
