/**
 * Unit checks for session 21: SEO redirects and link-check rules (blueprint section 14).
 * Run: node scripts/unit-phase10.cjs   (needs the devDependency "typescript" from npm ci)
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
  const dir = path.dirname(file);
  const req = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(dir, request)));
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const { normalizePath, validateRedirect, resolveTarget, checkChain, matchRedirect, isBrokenStatus, MAX_HOPS } = load('seo/seo.rules');
let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

check('paths are normalised: trailing slash removed, root kept', () => {
  assert.deepEqual(normalizePath('/services/'), { ok: true, value: '/services' });
  assert.deepEqual(normalizePath(' /  '.trim()), { ok: true, value: '/' });
  assert.deepEqual(normalizePath('/'), { ok: true, value: '/' });
});

check('external, protocol-relative and malformed paths are refused', () => {
  for (const bad of ['services', '//evil.example', 'https://evil.example', '/a b', '/a?x=1', '/a#top', '/a/../b', '/a\\b', '', 'x'.repeat(301), 42, null]) {
    assert.equal(normalizePath(bad).ok, false, `accepted ${JSON.stringify(bad)}`);
  }
});

check('a redirect validates, defaults to 301 and accepts the four statuses', () => {
  assert.deepEqual(validateRedirect({ from: '/old', to: '/new' }), { ok: true, value: { from: '/old', to: '/new', status: 301 } });
  for (const status of [301, 302, 307, 308]) assert.equal(validateRedirect({ from: '/a', to: '/b', status }).ok, true);
});

check('self-redirects and odd status codes are refused', () => {
  assert.equal(validateRedirect({ from: '/a', to: '/a/' }).ok, false);
  assert.equal(validateRedirect({ from: '/a', to: '/b', status: 303 }).ok, false);
  assert.equal(validateRedirect({ from: '/a', to: '/b', status: '301' }).ok, false);
});

check('a two-step loop is caught when the second edge is added', () => {
  const first = { from: '/a', to: '/b', status: 301, active: true };
  assert.equal(checkChain([first], { from: '/b', to: '/a', active: true }).ok, false);
});

check('a three-step loop is caught', () => {
  const rules = [
    { from: '/a', to: '/b', status: 301, active: true },
    { from: '/b', to: '/c', status: 301, active: true },
  ];
  assert.equal(checkChain(rules, { from: '/c', to: '/a', active: true }).ok, false);
});

check('a chain of ten hops is allowed and eleven is refused', () => {
  const edges = [];
  for (let i = 0; i < MAX_HOPS; i++) edges.push({ from: `/p${i}`, to: `/p${i + 1}`, status: 301, active: true });
  assert.equal(checkChain(edges.slice(0, -1), edges[edges.length - 1]).ok, true);
  const eleventh = { from: `/p${MAX_HOPS}`, to: `/p${MAX_HOPS + 1}`, active: true };
  assert.equal(checkChain(edges, eleventh).ok, false);
});

check('a new edge that feeds into a chain already at the limit is refused, even from an unrelated start', () => {
  const rules = [];
  for (let i = 0; i < MAX_HOPS; i++) rules.push({ from: `/q${i}`, to: `/q${i + 1}`, status: 301, active: true });
  assert.equal(checkChain(rules, { from: '/start', to: '/q0', active: true }).ok, false);
  assert.equal(checkChain(rules, { from: '/start', to: '/elsewhere', active: true }).ok, true);
});

check('editing an existing rule replaces it rather than adding a second', () => {
  const rules = [{ from: '/a', to: '/b', status: 301, active: true }];
  assert.equal(checkChain(rules, { from: '/a', to: '/c', active: true }).ok, true);
});

check('an inactive rule never counts towards a loop', () => {
  const rules = [{ from: '/a', to: '/b', status: 301, active: false }];
  assert.equal(checkChain(rules, { from: '/b', to: '/a', active: true }).ok, true);
});

check('turning a rule off is always allowed, even when it would otherwise be invalid', () => {
  const rules = [
    { from: '/a', to: '/b', status: 301, active: true },
    { from: '/b', to: '/a', status: 301, active: false },
  ];
  assert.equal(checkChain(rules, { from: '/b', to: '/a', active: false }).ok, true);
});

check('resolveTarget reports the final path and the number of hops', () => {
  const r = resolveTarget([{ from: '/a', to: '/b', active: true }, { from: '/b', to: '/c', active: true }], '/a');
  assert.deepEqual(r, { final: '/c', hops: 2, loop: false, tooLong: false });
});

check('matchRedirect matches the normalised path and ignores inactive rules', () => {
  const rules = [{ from: '/old', to: '/new', status: 308, active: true }, { from: '/gone', to: '/x', status: 301, active: false }];
  assert.equal(matchRedirect(rules, '/old/').to, '/new');
  assert.equal(matchRedirect(rules, '/gone'), null);
  assert.equal(matchRedirect(rules, '/none'), null);
  assert.equal(matchRedirect(rules, '//evil.example'), null);
});

check('link status: 4xx, 5xx and unreachable are broken, 2xx and 3xx are not', () => {
  assert.equal(isBrokenStatus(null), true);
  assert.equal(isBrokenStatus(404), true);
  assert.equal(isBrokenStatus(503), true);
  assert.equal(isBrokenStatus(200), false);
  assert.equal(isBrokenStatus(301), false);
});

console.log(`\n${passed} checks passed`);
