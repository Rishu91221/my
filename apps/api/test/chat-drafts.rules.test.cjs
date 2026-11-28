const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const d = load('enquiry-drafts/enquiry-drafts.rules');
const c = load('chat/chat.rules');

const day = 24 * 60 * 60 * 1000;
const at = new Date('2026-06-01T10:00:00Z');

test('a draft needs a name, a valid email and explicit consent', () => {
  const ok = d.validateDraft({ name: 'Asha Rao', email: 'asha@example.com', message: 'Need a website', consent: true });
  assert.equal(ok.ok, true, ok.ok ? '' : ok.problems.join(' | '));
  assert.equal(d.validateDraft({ name: 'Asha Rao', email: 'asha@example.com', consent: false }).ok, false);
  assert.equal(d.validateDraft({ name: 'Asha Rao', email: 'asha@example.com' }).ok, false);
  assert.equal(d.validateDraft({ name: 'A', email: 'asha@example.com', consent: true }).ok, false);
  assert.equal(d.validateDraft({ name: 'Asha', email: 'not-an-email', consent: true }).ok, false);
});

test('a draft message is optional, plain, and length-limited', () => {
  assert.equal(d.validateDraft({ name: 'Asha', email: 'a@b.co', consent: true }).value.message, null);
  assert.equal(d.validateDraft({ name: 'Asha', email: 'a@b.co', consent: true, message: 'x'.repeat(2001) }).ok, false);
  assert.equal(d.validateDraft({ name: 'Asha', email: 'a@b.co', consent: true, message: 'a\u0007b' }).ok, false);
});

test('the reminder is due after a day, once, and only while pending', () => {
  const state = { status: 'pending', reminderDueAt: new Date(at.getTime() + day), reminderSentAt: null, expiresAt: new Date(at.getTime() + 14 * day) };
  assert.equal(d.nextDraftAction(state, new Date(at.getTime() + day - 1)), 'none');
  assert.equal(d.nextDraftAction(state, new Date(at.getTime() + day)), 'remind');
  assert.equal(d.nextDraftAction({ ...state, reminderSentAt: new Date() }, new Date(at.getTime() + day)), 'none');
});

test('withdrawn, submitted and expired drafts are never reminded', () => {
  const base = { reminderDueAt: at, reminderSentAt: null, expiresAt: new Date(at.getTime() + 14 * day) };
  for (const status of ['withdrawn', 'submitted', 'expired']) {
    assert.equal(d.nextDraftAction({ ...base, status }, new Date(at.getTime() + 2 * day)), 'none', status);
  }
});

test('a draft past its lifetime is erased rather than reminded', () => {
  const state = { status: 'reminded', reminderDueAt: at, reminderSentAt: at, expiresAt: new Date(at.getTime() + 14 * day) };
  assert.equal(d.nextDraftAction(state, new Date(at.getTime() + 15 * day)), 'expire');
});

test('the reminder email names the visitor and carries a withdraw link', () => {
  const m = d.reminderEmail('Asha Rao', 'https://novahorizon.example', 'https://api.example/withdraw/abc');
  assert.ok(m.body.startsWith('Hi Asha,'));
  assert.ok(m.body.includes('https://api.example/withdraw/abc'));
  assert.ok(m.body.includes('https://novahorizon.example/contact'));
});

test('a chat message is trimmed, required, length-limited and plain', () => {
  assert.deepEqual(c.validateChatMessage('  hello  '), { ok: true, value: 'hello' });
  assert.equal(c.validateChatMessage('   ').ok, false);
  assert.equal(c.validateChatMessage('x'.repeat(2001)).ok, false);
  assert.equal(c.validateChatMessage('a\u0001b').ok, false);
  assert.equal(c.validateChatMessage(42).ok, false);
});

test('a poll cursor that is not a number starts from the beginning', () => {
  assert.equal(c.parseAfter('12'), 12);
  assert.equal(c.parseAfter('abc'), 0);
  assert.equal(c.parseAfter(undefined), 0);
  assert.equal(c.parseAfter('99999999999999999999'), 0);
});

test('the team is available Monday to Friday, 10:00 to 18:00 IST', () => {
  // 2026-06-01 is a Monday. 10:00 IST is 04:30 UTC.
  assert.equal(c.withinHours(new Date('2026-06-01T04:30:00Z')), true);
  assert.equal(c.withinHours(new Date('2026-06-01T04:29:00Z')), false);
  assert.equal(c.withinHours(new Date('2026-06-01T12:29:00Z')), true); // 17:59 IST, still open
  assert.equal(c.withinHours(new Date('2026-06-01T12:30:00Z')), false); // 18:00 IST
  assert.equal(c.withinHours(new Date('2026-06-06T05:00:00Z')), false); // Saturday
});
