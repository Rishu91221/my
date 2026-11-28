const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const m = load('messaging/mentions.rules');

test('mentions are found, lower-cased, unique and in order', () => {
  assert.deepEqual(m.extractMentions('Thanks @Asha, and @ravi.k, cc @asha'), ['asha', 'ravi.k']);
});

test('email addresses are not mentions', () => {
  assert.deepEqual(m.extractMentions('write to asha@example.com or @asha'), ['asha']);
  assert.deepEqual(m.extractMentions('mail name@host.io'), []);
});

test('mentions are split into known and unknown users', () => {
  const r = m.resolveMentions('@asha please check with @nobody', ['Asha']);
  assert.deepEqual(r, { resolved: ['asha'], unknown: ['nobody'] });
});

test('the number of mentions is capped', () => {
  const text = Array.from({ length: 30 }, (_, i) => `@user${i}`).join(' ');
  assert.equal(m.extractMentions(text).length, m.MAX_MENTIONS);
});

test('mention recipients are canonical usernames, exclude the author, and skip unknown names', () => {
  const to = m.mentionRecipients('Asha', '@asha, @Ravi and @nobody', ['Asha', 'Ravi']);
  assert.deepEqual(to, ['Ravi']);
  assert.deepEqual(m.mentionRecipients('a', '@ravi', ['Ravi']), ['Ravi']);
});
