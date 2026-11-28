const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const a = load('ai/ai.assist.rules');
const r = load('ai/ai.rules');

test('consultant and knowledge answers are low risk, so they run without a second approver', () => {
  assert.equal(r.riskOf('consultant'), 'low');
  assert.equal(r.riskOf('knowledge_answer'), 'low');
  assert.equal(r.riskOf('send_email'), 'sensitive');
  assert.equal(r.riskOf('some_unknown_kind'), 'sensitive');
});

test('provider body has the model, output limit and a separate system prompt', () => {
  const body = a.buildMessagesBody({ model: 'm1', system: 'Be brief.', messages: [{ role: 'user', content: 'Hi' }], maxTokens: 500 });
  assert.equal(body.ok, true);
  assert.equal(body.value.system, 'Be brief.');
  assert.equal(body.value.max_tokens, 500);
  assert.deepEqual(body.value.messages, [{ role: 'user', content: 'Hi' }]);
});

test('provider body refuses an empty message, a bad role and an out-of-range output limit', () => {
  assert.equal(a.buildMessagesBody({ model: 'm', messages: [{ role: 'user', content: '  ' }], maxTokens: 10 }).ok, false);
  assert.equal(a.buildMessagesBody({ model: 'm', messages: [{ role: 'system', content: 'x' }], maxTokens: 10 }).ok, false);
  assert.equal(a.buildMessagesBody({ model: 'm', messages: [{ role: 'user', content: 'x' }], maxTokens: 9999 }).ok, false);
  assert.equal(a.buildMessagesBody({ model: '', messages: [{ role: 'user', content: 'x' }], maxTokens: 10 }).ok, false);
});

test('reply text and token counts are read; a reply with no text is an error', () => {
  const ok = a.parseMessagesResponse({ model: 'm1', content: [{ type: 'text', text: 'Hello' }, { type: 'text', text: 'there' }], usage: { input_tokens: 12, output_tokens: 3 } });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.text, 'Hello\nthere');
  assert.deepEqual(ok.value.usage, { inputTokens: 12, outputTokens: 3 });
  assert.equal(a.parseMessagesResponse({ content: [{ type: 'tool_use' }] }).ok, false);
  assert.equal(a.parseMessagesResponse(null).ok, false);
});

test('output is stripped of markup and contact details, then capped', () => {
  assert.equal(a.sanitizeOutput('<script>alert(1)</script>Hello <b>there</b>'), 'alert(1)Hello there');
  assert.match(a.sanitizeOutput('Write to priya@example.com'), /\[email\]/);
  assert.equal(a.sanitizeOutput('x'.repeat(5000)).length, a.MAX_OUTPUT_CHARS);
});

test('consultant history is limited to six earlier messages with fixed roles and lengths', () => {
  const ok = a.validateConsultantTurns([{ role: 'user', content: 'We run a clinic.' }], 'We need booking.');
  assert.equal(ok.ok, true);
  assert.equal(ok.value.length, 2);
  assert.equal(ok.value[1].role, 'user');
  assert.equal(a.validateConsultantTurns(Array(7).fill({ role: 'user', content: 'x' }), 'hi').ok, false);
  assert.equal(a.validateConsultantTurns([{ role: 'system', content: 'x' }], 'hi').ok, false);
  assert.equal(a.validateConsultantTurns([], '   ').ok, false);
  assert.equal(a.validateConsultantTurns([], 'x'.repeat(1001)).ok, false);
});

test('article retrieval ranks title matches above body matches and drops articles with no match', () => {
  const articles = [
    { slug: 'refunds', title: 'How refunds work', body: 'Refund requests are reviewed within five days.' },
    { slug: 'invoices', title: 'Invoice basics', body: 'A refund appears as a credit on the next invoice.' },
    { slug: 'unrelated', title: 'Office hours', body: 'We are open on weekdays.' },
  ];
  // Matching is by whole word with no stemming, so "refund" does not match "refunds". Only "refunds" and "work" match here.
  const top = a.pickTop(articles, 'how do refunds work?', 5);
  assert.deepEqual(top.map((x) => x.slug), ['refunds']);
  assert.equal(a.pickTop(articles, 'and the of', 5).length, 0);
  const titleVsBody = [
    { slug: 'body-only', title: 'Hours', body: 'Billing questions go to the team.' },
    { slug: 'title-match', title: 'Billing', body: 'Payments and cards.' },
  ];
  assert.deepEqual(a.pickTop(titleVsBody, 'billing', 5).map((x) => x.slug), ['title-match', 'body-only']);
});

test('knowledge prompt carries only the chosen articles, truncated, with their slugs', () => {
  const built = a.buildKnowledgeMessages('refund time?', [{ slug: 'refunds', title: 'Refunds', body: 'y'.repeat(3000) }]);
  assert.equal(built.ok, true);
  assert.match(built.value[0].content, /\[refunds\]/);
  assert.ok(built.value[0].content.length < 2000);
  assert.equal(a.buildKnowledgeMessages('hi', []).ok, false);
});

test('meeting summary prompt needs a real transcript within bounds', () => {
  assert.equal(a.buildSummaryPrompt('short').ok, false);
  assert.equal(a.buildSummaryPrompt('x'.repeat(a.SUMMARY_MAX_CHARS + 1)).ok, false);
  const ok = a.buildSummaryPrompt('Decisions were made about the launch. '.repeat(10));
  assert.equal(ok.ok, true);
  assert.match(ok.value, /Action items/);
});

test('proposal facts carry the total and lines, and never a person or contact detail', () => {
  const facts = a.buildProposalFacts({
    number: 'Q-2026-0007', company: 'Acme', status: 'draft', currency: 'INR', totalMinor: 118000, validUntil: '2026-12-31',
    items: [{ description: 'Website build', quantity: 1, amountMinor: 100000 }],
  });
  assert.equal(facts.ok, true);
  assert.match(facts.value, /Total: INR 1180\.00/);
  assert.match(facts.value, /Client company: Acme/);
  assert.doesNotMatch(facts.value, /@/);
  assert.equal(a.buildProposalFacts({ number: 'Q', company: null, status: 'draft', currency: 'INR', totalMinor: 0, validUntil: null, items: [] }).ok, false);
});

test('ticket category suggestions are accepted only when they are one allowed word', () => {
  assert.equal(a.parseTicketCategory('billing'), 'billing');
  assert.equal(a.parseTicketCategory('  Bug.  '), 'bug');
  assert.equal(a.parseTicketCategory('I think this is a bug'), null);
  assert.equal(a.parseTicketCategory('payroll'), null);
});

test('usage summary totals requests and cost and groups by kind and model', () => {
  const s = a.summariseUsage([
    { kind: 'consultant', model: 'm1', costMicros: 300, status: 'completed' },
    { kind: 'consultant', model: 'm1', costMicros: 200, status: 'failed' },
    { kind: 'draft_proposal', model: null, costMicros: 900, status: 'completed' },
  ]);
  assert.deepEqual(s.total, { requests: 3, costMicros: 1400, failed: 1 });
  assert.equal(s.byKind[0].name, 'draft_proposal');
  assert.equal(s.byModel.find((x) => x.name === 'unknown').requests, 1);
});

test('budget status reports remaining money and whether the cap is reached', () => {
  assert.deepEqual(a.budgetStatus(1000, 250), { capMicros: 1000, spentMicros: 250, remainingMicros: 750, percentUsed: 25, exhausted: false });
  assert.equal(a.budgetStatus(1000, 1200).remainingMicros, 0);
  assert.equal(a.budgetStatus(1000, 1200).exhausted, true);
  assert.equal(a.budgetStatus(0, 0).percentUsed, 0);
});
