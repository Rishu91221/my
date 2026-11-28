/**
 * Unit checks for the pure rules of blueprint sections 15, 16, 17 and 27.
 * Run: node scripts/unit-phase2.cjs   (needs the devDependency "typescript" from npm ci)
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

const cond = load('common/conditions');
const life = load('lifecycle/lifecycle.rules');
const wf = load('workflows/workflow.rules');
const mkt = load('marketing/marketing.rules');
const ai = load('ai/ai.rules');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// Conditions (shared by workflows and segments)
check('conditions: eq, numeric ordering, case-insensitive contains, in', () => {
  const data = { lead: { score: 70 }, company: { industry: 'FinTech Lending' }, source: 'web' };
  assert.equal(cond.matchesAll([{ field: 'lead.score', op: 'gte', value: 70 }], data), true);
  assert.equal(cond.matchesAll([{ field: 'lead.score', op: 'gt', value: 70 }], data), false);
  assert.equal(cond.matchesAll([{ field: 'company.industry', op: 'contains', value: 'fintech' }], data), true);
  assert.equal(cond.matchesAll([{ field: 'source', op: 'in', value: ['web', 'referral'] }], data), true);
});
check('conditions: ordering on non-numbers never matches; empty list matches; missing field fails', () => {
  assert.equal(cond.compare('10', 'gt', 5), false);
  assert.equal(cond.matchesAll([], {}), true);
  assert.equal(cond.matchesAll([{ field: 'nope.deep', op: 'eq', value: 1 }], {}), false);
});

// Lifecycle (section 27)
check('lifecycle: one forward step is allowed, a skip is refused', () => {
  assert.equal(life.canTransition('explore', 'consult', undefined).ok, true);
  const skip = life.canTransition('discover', 'qualify');
  assert.equal(skip.ok, false);
  assert.match(skip.error, /Cannot skip/);
});
check('lifecycle: moving back needs a reason of at least 5 characters', () => {
  assert.equal(life.canTransition('propose', 'qualify').ok, false);
  assert.equal(life.canTransition('propose', 'qualify', 'ok').ok, false);
  assert.equal(life.canTransition('propose', 'qualify', 'scope changed').ok, true);
});
check('lifecycle: same stage refused; grow may return to propose without a reason', () => {
  assert.equal(life.canTransition('execute', 'execute', 'reason here').ok, false);
  assert.equal(life.canTransition('grow', 'propose').ok, true);
});
check('lifecycle: events advance only forward and unknown events do nothing', () => {
  assert.equal(life.forwardStageForEvent('propose', 'quote.accepted'), 'contract');
  assert.equal(life.forwardStageForEvent('execute', 'quote.sent'), null, 'must not move backward');
  assert.equal(life.forwardStageForEvent('discover', 'something.else'), null);
  assert.equal(life.forwardStageForEvent('discover', 'constructor'), null, 'no prototype lookups');
});
check('lifecycle: stage names validated', () => {
  assert.equal(life.isStage('onboard'), true);
  assert.equal(life.isStage('launch'), false);
  assert.equal(life.isStage(3), false);
});

// Workflow engine (section 17)
const goodDef = {
  trigger: 'quote.accepted',
  conditions: [{ field: 'quote.totalMinor', op: 'gte', value: 100000 }],
  actions: [{ type: 'notify', params: { to: 'owner' } }, { type: 'create_task', params: { title: 'Kick off' } }],
};
check('workflow: a valid definition passes validation', () => {
  const r = wf.validateDefinition(goodDef);
  assert.equal(r.ok, true);
  assert.equal(r.value.actions.length, 2);
});
check('workflow: bad trigger, operator, action type and params are refused', () => {
  assert.equal(wf.validateDefinition({ ...goodDef, trigger: 'made.up' }).ok, false);
  assert.equal(wf.validateDefinition({ ...goodDef, conditions: [{ field: 'a', op: 'like', value: 'x' }] }).ok, false);
  assert.equal(wf.validateDefinition({ ...goodDef, actions: [{ type: 'run_shell', params: {} }] }).ok, false);
  assert.equal(wf.validateDefinition({ ...goodDef, actions: [{ type: 'notify', params: [] }] }).ok, false);
  assert.equal(wf.validateDefinition({ ...goodDef, actions: [] }).ok, false);
  assert.equal(wf.validateDefinition(null).ok, false);
});
check('workflow: action and condition limits enforced', () => {
  const many = Array.from({ length: wf.MAX_ACTIONS + 1 }, () => ({ type: 'notify', params: {} }));
  assert.equal(wf.validateDefinition({ ...goodDef, actions: many }).ok, false);
  const tooMany = Array.from({ length: wf.MAX_CONDITIONS + 1 }, () => ({ field: 'a', op: 'eq', value: 1 }));
  assert.equal(wf.validateDefinition({ ...goodDef, conditions: tooMany }).ok, false);
});
check('workflow: the same event never starts the same workflow twice (idempotency key)', () => {
  assert.equal(wf.runKey(4, 'quote-9-accepted'), '4:quote-9-accepted');
  assert.notEqual(wf.runKey(4, 'a'), wf.runKey(5, 'a'));
});
check('workflow: backoff doubles from one minute and caps at one hour', () => {
  assert.equal(wf.retryDelayMs(1), 60_000);
  assert.equal(wf.retryDelayMs(2), 120_000);
  assert.equal(wf.retryDelayMs(3), 240_000);
  assert.equal(wf.retryDelayMs(20), 3_600_000);
});

async function stepTests() {
  // A step that fails once, then succeeds. Completed steps must not run again.
  const calls = { first: 0, second: 0 };
  let flaky = 0;
  const actions = [{ type: 'notify', params: {} }, { type: 'create_task', params: {} }];
  let steps = wf.initialSteps(actions);
  const runner = async (step) => {
    if (step.index === 0) { calls.first += 1; return { ok: true }; }
    calls.second += 1;
    flaky += 1;
    return flaky === 1 ? { ok: false, error: 'outbox busy' } : { ok: true };
  };
  let res = await wf.runSteps(steps, runner);
  assert.equal(res.outcome.status, 'retry');
  assert.equal(res.outcome.delayMs, 60_000);
  assert.equal(res.steps[0].status, 'done');
  res = await wf.runSteps(res.steps, runner);
  assert.equal(res.outcome.status, 'completed');
  assert.equal(calls.first, 1, 'finished step ran only once');
  assert.equal(calls.second, 2);
  console.log('ok - workflow: completed steps are not re-run after a retry');

  // Always failing: retried up to MAX_ATTEMPTS, then the run is failed.
  steps = wf.initialSteps([{ type: 'send_email', params: {} }]);
  let outcome;
  for (let i = 0; i < wf.MAX_ATTEMPTS; i += 1) {
    ({ outcome, steps } = await wf.runSteps(steps, async () => ({ ok: false, error: 'provider down' })));
  }
  assert.equal(outcome.status, 'failed');
  assert.equal(steps[0].attempts, wf.MAX_ATTEMPTS);
  assert.equal(steps[0].error, 'provider down');
  console.log('ok - workflow: a step that keeps failing ends the run after MAX_ATTEMPTS');
  passed += 2;
}

// Marketing (section 15)
const t = (d) => new Date(d);
check('marketing: no marketing consent means no marketing', () => {
  assert.equal(mkt.canMarket([], 'email').ok, false);
});
check('marketing: transactional consent does not allow marketing', () => {
  const c = [{ channel: 'email', purpose: 'transactional', status: 'granted', recordedAt: t('2026-01-01') }];
  assert.equal(mkt.canMarket(c, 'email').ok, false);
});
check('marketing: a later withdrawal beats an earlier grant; a later re-grant allows again', () => {
  const grant = { channel: 'email', purpose: 'marketing', status: 'granted', recordedAt: t('2026-01-01') };
  const withdraw = { channel: 'email', purpose: 'marketing', status: 'withdrawn', recordedAt: t('2026-02-01') };
  const regrant = { channel: 'email', purpose: 'marketing', status: 'granted', recordedAt: t('2026-03-01') };
  assert.equal(mkt.canMarket([grant, withdraw], 'email').ok, false);
  assert.equal(mkt.canMarket([grant, withdraw, regrant], 'email').ok, true);
});
check('marketing: consent is per channel', () => {
  const c = [{ channel: 'email', purpose: 'marketing', status: 'granted', recordedAt: t('2026-01-01') }];
  assert.equal(mkt.canMarket(c, 'sms').ok, false);
});
check('marketing: first touch gets the credit, regardless of input order', () => {
  const touches = [
    { source: 'linkedin', at: t('2026-03-01') },
    { source: 'google', at: t('2026-01-15') },
  ];
  assert.equal(mkt.firstTouch(touches).source, 'google');
  assert.equal(mkt.firstTouch([]), null);
});
check('marketing: tracking links replace existing utm tags and keep other params', () => {
  const url = mkt.trackingUrl('https://www.example.com/services?ref=x&utm_source=old&utm_campaign=old', {
    source: 'newsletter', medium: 'email', campaign: 'autumn-2026',
  });
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('ref'), 'x');
  assert.equal(parsed.searchParams.get('utm_source'), 'newsletter');
  assert.equal(parsed.searchParams.get('utm_campaign'), 'autumn-2026');
  assert.equal(parsed.searchParams.getAll('utm_source').length, 1);
});
check('marketing: tracking links must be https and utm values must be plain', () => {
  const utm = { source: 'a', medium: 'b', campaign: 'c' };
  assert.throws(() => mkt.trackingUrl('http://example.com', utm), /https/);
  assert.throws(() => mkt.trackingUrl('https://example.com', { ...utm, campaign: 'x y&z' }), /invalid/);
});
check('marketing: segment membership uses the shared rules', () => {
  assert.equal(mkt.inSegment({ industry: 'Healthcare', score: 55 }, [
    { field: 'industry', op: 'in', value: ['Healthcare', 'Education'] },
    { field: 'score', op: 'gte', value: 50 },
  ]), true);
});

// AI (section 16)
check('ai: unknown actions are sensitive, so they need approval', () => {
  assert.equal(ai.riskOf('summarise_meeting'), 'low');
  assert.equal(ai.riskOf('brand_new_thing'), 'sensitive');
  assert.equal(ai.riskOf('constructor'), 'sensitive', 'no prototype lookups');
  assert.equal(ai.initialStatus('draft_proposal'), 'approved');
  assert.equal(ai.initialStatus('issue_refund'), 'pending_approval');
});
check('ai: four-eyes rule. The requester cannot approve their own request', () => {
  assert.equal(ai.canApprove('rishabh', 'rishabh', 'pending_approval').ok, false);
  assert.equal(ai.canApprove('rishabh', 'sara', 'pending_approval').ok, true);
  assert.equal(ai.canApprove('rishabh', 'sara', 'completed').ok, false, 'already decided');
});
check('ai: cost is micro-dollars from token prices, and the budget cap holds', () => {
  const cost = ai.costMicros({ inputTokens: 1_000_000, outputTokens: 500_000 }, { inputPerMTok: 3_000_000, outputPerMTok: 15_000_000 });
  assert.equal(cost, 10_500_000);
  assert.equal(ai.withinBudget(90, 100, 10), true);
  assert.equal(ai.withinBudget(90, 100, 11), false);
});
check('ai: PII is redacted before text leaves for a provider', () => {
  const out = ai.redactPII('Mail priya@acme.co.uk, call +44 20 7946 0958, card 4111 1111 1111 1111.');
  assert.equal(out.includes('priya@'), false);
  assert.equal(out.includes('7946'), false);
  assert.equal(out.includes('4111'), false);
  assert.equal(ai.redactPII('Scope: 3 pages, due Friday'), 'Scope: 3 pages, due Friday');
});

check('marketing: unsubscribe tokens verify only for the same contact, channel and secret', () => {
  const secret = 'a'.repeat(64);
  const t = mkt.unsubscribeToken(secret, 7, 'email');
  assert.equal(mkt.verifyUnsubscribeToken(secret, 7, 'email', t), true);
  assert.equal(mkt.verifyUnsubscribeToken(secret, 8, 'email', t), false, 'another contact');
  assert.equal(mkt.verifyUnsubscribeToken(secret, 7, 'sms', t), false, 'another channel');
  assert.equal(mkt.verifyUnsubscribeToken('b'.repeat(64), 7, 'email', t), false, 'another secret');
  assert.equal(mkt.verifyUnsubscribeToken(secret, 7, 'email', 'not-hex'), false);
});
check('marketing: unsubscribe links are https only and carry contact, channel and token', () => {
  const secret = 'a'.repeat(64);
  const link = new URL(mkt.unsubscribeLink('https://nova-api.example.com', secret, 7, 'email'));
  assert.equal(link.pathname, '/v1/public/marketing/unsubscribe');
  assert.equal(link.searchParams.get('c'), '7');
  assert.equal(link.searchParams.get('ch'), 'email');
  assert.equal(mkt.verifyUnsubscribeToken(secret, 7, 'email', link.searchParams.get('t')), true);
  assert.throws(() => mkt.unsubscribeLink('http://nova-api.example.com', secret, 7, 'email'), /https/);
});

check('marketing: email footer fails closed without an https API base', () => {
  const secret = 'a'.repeat(64);
  const ok = mkt.marketingBodyWithFooter('Hello', 'https://nova-api.example.com', secret, 7);
  assert.equal(ok.ok, true);
  assert.match(ok.body, /Unsubscribe: https:\/\/nova-api\.example\.com\/v1\/public\/marketing\/unsubscribe/);
  assert.equal(mkt.marketingBodyWithFooter('Hello', undefined, secret, 7).ok, false);
  assert.equal(mkt.marketingBodyWithFooter('Hello', 'http://insecure.example.com', secret, 7).ok, false);
});

stepTests().then(() => console.log(`\n${passed} checks passed`)).catch((e) => {
  console.error(e);
  process.exit(1);
});
