/**
 * Unit checks for blueprint section 21 (outbound webhooks) and section 9 (project archiving).
 * Run: node scripts/unit-phase17.cjs   (uses the "typescript" package to read the TS sources)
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

const wh = load('webhooks/webhook.rules');
const arc = load('projects/archive.rules');
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok  ${name}`);
};

// --- URL policy ---
check('accepts a public https domain', () => {
  const r = wh.validateEndpointUrl('https://hooks.example.com/nova/events');
  assert.equal(r.ok, true);
});
check('refuses plain http', () => assert.equal(wh.validateEndpointUrl('http://hooks.example.com/x').ok, false));
check('refuses embedded credentials', () => assert.equal(wh.validateEndpointUrl('https://user:pw@hooks.example.com/x').ok, false));
check('refuses non-standard port', () => assert.equal(wh.validateEndpointUrl('https://hooks.example.com:8443/x').ok, false));
check('accepts explicit port 443 (normalised away)', () => assert.equal(wh.validateEndpointUrl('https://hooks.example.com:443/x').ok, true));
check('refuses localhost and internal names', () => {
  for (const u of ['https://localhost/x', 'https://api.localhost/x', 'https://db.internal/x', 'https://printer.local/x']) {
    assert.equal(wh.validateEndpointUrl(u).ok, false, u);
  }
});
check('refuses private, loopback and metadata IPv4 literals', () => {
  for (const u of ['https://127.0.0.1/x', 'https://10.2.3.4/x', 'https://192.168.1.10/x', 'https://172.16.0.5/x', 'https://169.254.169.254/latest', 'https://100.64.0.1/x', 'https://0.0.0.0/x']) {
    assert.equal(wh.validateEndpointUrl(u).ok, false, u);
  }
});
check('refuses IPv6 literals', () => assert.equal(wh.validateEndpointUrl('https://[::1]/x').ok, false));
check('refuses a public IP literal (domain names only)', () => assert.equal(wh.validateEndpointUrl('https://8.8.8.8/x').ok, false));
check('refuses a single-label host', () => assert.equal(wh.validateEndpointUrl('https://intranet/x').ok, false));
check('refuses garbage input', () => assert.equal(wh.validateEndpointUrl('not a url').ok, false));
check('does not mistake 172.32 for private space', () => assert.equal(wh.validateEndpointUrl('https://172.32.0.1.example.com/x').ok, true));

// --- signing ---
const secret = wh.newSecret();
check('secret has the whsec_ prefix and enough entropy', () => {
  assert.match(secret, /^whsec_[A-Za-z0-9_-]{30,}$/);
  assert.notEqual(wh.newSecret(), secret);
});
check('signature verifies for the same body and time', () => {
  const body = '{"id":"project.created:1"}';
  const header = wh.signBody(secret, 1_800_000_000, body);
  assert.equal(wh.verifySignature(secret, header, body, 1_800_000_010), true);
});
check('signature fails when the body is changed', () => {
  const header = wh.signBody(secret, 1_800_000_000, '{"a":1}');
  assert.equal(wh.verifySignature(secret, header, '{"a":2}', 1_800_000_000), false);
});
check('signature fails with the wrong secret', () => {
  const header = wh.signBody(secret, 1_800_000_000, '{"a":1}');
  assert.equal(wh.verifySignature(wh.newSecret(), header, '{"a":1}', 1_800_000_000), false);
});
check('signature older than the tolerance is refused (replay)', () => {
  const body = '{"a":1}';
  const header = wh.signBody(secret, 1_800_000_000, body);
  assert.equal(wh.verifySignature(secret, header, body, 1_800_000_000 + wh.SIGNATURE_TOLERANCE_SECONDS + 1), false);
});
check('malformed signature headers are refused', () => {
  assert.equal(wh.verifySignature(secret, 'garbage', '{}', 1_800_000_000), false);
  assert.equal(wh.verifySignature(secret, 't=abc,v1=00', '{}', 1_800_000_000), false);
  assert.equal(wh.verifySignature(secret, 't=1800000000', '{}', 1_800_000_000), false);
});
check('signature header has the t= and v1= shape', () => {
  assert.match(wh.signBody(secret, 1_800_000_000, '{}'), /^t=1800000000,v1=[0-9a-f]{64}$/);
});

// --- subscription, status and delivery policy ---
check('subscription matches exact event names only', () => {
  assert.equal(wh.endpointSubscribes(['project.created'], 'project.created'), true);
  assert.equal(wh.endpointSubscribes(['project.created'], 'project.deleted'), false);
  assert.equal(wh.endpointSubscribes([], 'project.created'), false);
});
check('only 2xx counts as success', () => {
  assert.equal(wh.isSuccessStatus(200), true);
  assert.equal(wh.isSuccessStatus(204), true);
  assert.equal(wh.isSuccessStatus(301), false);
  assert.equal(wh.isSuccessStatus(500), false);
});
check('back-off doubles and is capped at one hour', () => {
  assert.equal(wh.retryDelayMs(1), 60_000);
  assert.equal(wh.retryDelayMs(2), 120_000);
  assert.equal(wh.retryDelayMs(3), 240_000);
  assert.equal(wh.retryDelayMs(30), 3_600_000);
});
check('a successful attempt is delivered', () => assert.deepEqual(wh.deliveryOutcome(1, true), { status: 'delivered' }));
check('a failed early attempt is retried after back-off', () => assert.deepEqual(wh.deliveryOutcome(1, false), { status: 'retrying', delayMs: 60_000 }));
check('the last allowed attempt fails for good', () => assert.deepEqual(wh.deliveryOutcome(wh.MAX_DELIVERY_ATTEMPTS, false), { status: 'failed' }));
check('the event list is not empty and names are lowercase dotted', () => {
  assert.ok(wh.WEBHOOK_EVENTS.length >= 1);
  for (const e of wh.WEBHOOK_EVENTS) assert.match(e, /^[a-z]+\.[a-z_]+$/);
});

// --- project archiving ---
check('a done project can be archived', () => assert.equal(arc.canArchive({ status: 'done', archivedAt: null }).ok, true));
check('an on-hold project can be archived', () => assert.equal(arc.canArchive({ status: 'on_hold', archivedAt: null }).ok, true));
check('an active project cannot be archived', () => assert.equal(arc.canArchive({ status: 'active', archivedAt: null }).ok, false));
check('a planning project cannot be archived', () => assert.equal(arc.canArchive({ status: 'planning', archivedAt: null }).ok, false));
check('an archived project cannot be archived again', () => assert.equal(arc.canArchive({ status: 'done', archivedAt: new Date() }).ok, false));
check('only an archived project can be unarchived', () => {
  assert.equal(arc.canUnarchive({ archivedAt: new Date() }).ok, true);
  assert.equal(arc.canUnarchive({ archivedAt: null }).ok, false);
});

console.log(`\n${passed} checks passed`);
