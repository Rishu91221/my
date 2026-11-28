// Pure checks for src/lib/communication.ts. Run: node --experimental-strip-types scripts/unit-communication.ts
import assert from 'node:assert/strict';
import {
  canCancel, channelSlugProblem, charsLeft, feedKindLabel, formatWhen, isCommunicationTab, isHttpsLink, localToIso,
  MESSAGE_LIMIT, meetingProblem, messageProblem, nextTab, parseUsernames, sortNewest, unreadLabel,
} from '../src/lib/communication.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

const FAR_FUTURE_LOCAL = '2099-01-15T10:00';
const form = (over: Partial<Parameters<typeof meetingProblem>[0]> = {}) => ({
  title: 'Sprint review', startsAtLocal: FAR_FUTURE_LOCAL, durationMinutes: 60, attendees: 'asha, ravi', videoUrl: '', ...over,
});

check('tabs: the five tabs are known and unknown names are refused', () => {
  for (const t of ['messages', 'channels', 'meetings', 'activity', 'preferences']) assert.equal(isCommunicationTab(t), true);
  assert.equal(isCommunicationTab('admin'), false);
  assert.equal(isCommunicationTab(null), false);
});

check('arrow keys move between tabs and wrap at both ends', () => {
  assert.equal(nextTab('messages', 'ArrowRight'), 'channels');
  assert.equal(nextTab('preferences', 'ArrowRight'), 'messages');
  assert.equal(nextTab('messages', 'ArrowLeft'), 'preferences');
  assert.equal(nextTab('channels', 'Home'), 'messages');
  assert.equal(nextTab('channels', 'End'), 'preferences');
  assert.equal(nextTab('activity', 'Enter'), 'activity');
});

check('message length is counted in code points, so emoji count once', () => {
  assert.equal(charsLeft(''), MESSAGE_LIMIT);
  assert.equal(charsLeft('a'.repeat(MESSAGE_LIMIT)), 0);
  assert.equal(charsLeft('a'.repeat(MESSAGE_LIMIT + 1)), -1);
  assert.equal(charsLeft('😀'.repeat(3)), MESSAGE_LIMIT - 3);
});

check('a message needs a recipient, a body, and must not be sent to yourself', () => {
  assert.equal(messageProblem('hi', '', 'asha'), 'Choose who to message');
  assert.equal(messageProblem('hi', 'asha', 'asha'), 'You cannot message yourself');
  assert.equal(messageProblem('   ', 'ravi', 'asha'), 'Write a message first');
  assert.equal(messageProblem('a'.repeat(MESSAGE_LIMIT + 1), 'ravi', 'asha'), `Use ${MESSAGE_LIMIT} characters or fewer`);
  assert.equal(messageProblem('hello', 'ravi', 'asha'), null);
});

check('attendee text becomes a unique list, whatever the separator', () => {
  assert.deepEqual(parseUsernames('asha, ravi;  mira\nasha'), ['asha', 'ravi', 'mira']);
  assert.deepEqual(parseUsernames('   '), []);
});

check('datetime-local values convert to ISO, and bad input gives null', () => {
  assert.equal(localToIso(''), null);
  assert.equal(localToIso('not a date'), null);
  const iso = localToIso(FAR_FUTURE_LOCAL);
  assert.ok(iso && iso.endsWith('Z'));
});

check('video links must be https with a host name, and may be left empty', () => {
  assert.equal(isHttpsLink(''), true);
  assert.equal(isHttpsLink('https://meet.example.com/room'), true);
  assert.equal(isHttpsLink('http://meet.example.com/room'), false);
  assert.equal(isHttpsLink('https://localhost/room'), false);
  assert.equal(isHttpsLink('https://a:b@meet.example.com'), false);
  assert.equal(isHttpsLink('javascript:alert(1)'), false);
});

check('meeting form: title, future start, duration choice, attendee cap and video link', () => {
  const now = Date.parse('2026-11-01T00:00:00Z');
  assert.equal(meetingProblem(form(), now), null);
  assert.equal(meetingProblem(form({ title: 'x' }), now), 'Give the meeting a title of at least 2 characters');
  assert.equal(meetingProblem(form({ startsAtLocal: '' }), now), 'Choose a valid start date and time');
  assert.equal(meetingProblem(form({ startsAtLocal: '2000-01-01T10:00' }), now), 'The start time must be in the future');
  assert.equal(meetingProblem(form({ durationMinutes: 14 }), now), 'Choose a duration');
  assert.equal(meetingProblem(form({ durationMinutes: 240 }), now), null);
  const many = Array.from({ length: 21 }, (_, i) => `admin${i}`).join(',');
  assert.equal(meetingProblem(form({ attendees: many }), now), 'A meeting can have at most 20 attendees');
  assert.equal(meetingProblem(form({ videoUrl: 'http://x.example.com' }), now), 'The video link must start with https:// and include a real host name');
});

check('channel slugs follow the API rule', () => {
  assert.equal(channelSlugProblem('delivery-team'), null);
  assert.notEqual(channelSlugProblem('Delivery'), null);
  assert.notEqual(channelSlugProblem('a'), null);
  assert.notEqual(channelSlugProblem('double--dash'), null);
});

check('newest items come first, and items with a bad date sort last', () => {
  const sorted = sortNewest([
    { id: 'a', at: '2026-01-01T00:00:00Z' },
    { id: 'b', at: 'not a date' },
    { id: 'c', at: '2026-03-01T00:00:00Z' },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['c', 'a', 'b']);
});

check('unread label reads correctly for zero, one and many', () => {
  assert.equal(unreadLabel(0), 'No unread messages');
  assert.equal(unreadLabel(1), '1 unread message');
  assert.equal(unreadLabel(4), '4 unread messages');
});

check('only the organizer of a scheduled meeting can cancel it', () => {
  assert.equal(canCancel({ organizerUsername: 'asha', status: 'scheduled' }, 'asha'), true);
  assert.equal(canCancel({ organizerUsername: 'asha', status: 'scheduled' }, 'ravi'), false);
  assert.equal(canCancel({ organizerUsername: 'asha', status: 'cancelled' }, 'asha'), false);
});

check('labels for feed kinds and invalid times fall back safely', () => {
  assert.equal(feedKindLabel('meeting'), 'Meeting');
  assert.equal(feedKindLabel('something_new'), 'Update');
  assert.equal(formatWhen(null), '—');
  assert.equal(formatWhen('not a date'), 'not a date');
});

console.log(`\n${passed} checks passed`);
