/**
 * Unit checks for blueprint section 18 (internal messaging, channels, meetings, activity feed, notification preferences).
 * Run: NODE_PATH=<dir with zod and typescript> node scripts/unit-phase14.cjs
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

const r = load('messaging/messaging.rules');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

const MIN = 60_000;
const NOW = Date.parse('2026-11-01T09:00:00Z');
const at = (iso) => Date.parse(iso);
const meetingBase = {
  title: 'Sprint review',
  startsAt: '2026-11-02T10:00:00Z',
  durationMinutes: 60,
  attendees: [],
  projectId: null,
  videoUrl: undefined,
};

check('message body: plain text up to 4000 characters, trimmed, no control characters', () => {
  const ok = r.directSendSchema.safeParse({ to: 'asha.k', body: '  hello  ' });
  assert.equal(ok.success, true);
  assert.equal(ok.data.body, 'hello');
  assert.equal(r.directSendSchema.safeParse({ to: 'asha.k', body: 'x'.repeat(4000) }).success, true);
  assert.equal(r.directSendSchema.safeParse({ to: 'asha.k', body: 'x'.repeat(4001) }).success, false);
  assert.equal(r.directSendSchema.safeParse({ to: 'asha.k', body: '   ' }).success, false);
  assert.equal(r.directSendSchema.safeParse({ to: 'asha.k', body: 'bad\u0007bell' }).success, false);
  assert.equal(r.directSendSchema.safeParse({ to: 'asha.k', body: 'line one\nline two\tindented' }).success, true);
});

check('usernames are 2 to 64 safe characters', () => {
  assert.equal(r.usernameSchema.safeParse('a').success, false);
  assert.equal(r.usernameSchema.safeParse('ops.lead_1').success, true);
  assert.equal(r.usernameSchema.safeParse('bad name').success, false);
  assert.equal(r.usernameSchema.safeParse('<script>').success, false);
});

check('channel slugs are lowercase with single dashes, unique key handled by the database', () => {
  const slug = (s) => r.channelCreateSchema.safeParse({ slug: s, name: 'Delivery' }).success;
  assert.equal(slug('delivery-team'), true);
  assert.equal(slug('Delivery'), false);
  assert.equal(slug('delivery--team'), false);
  assert.equal(slug('-team'), false);
  assert.equal(slug('a'), false);
});

check('thread key is the same whichever side asks', () => {
  assert.equal(r.threadKeyFor('asha', 'ravi'), r.threadKeyFor('ravi', 'asha'));
  assert.notEqual(r.threadKeyFor('asha', 'ravi'), r.threadKeyFor('asha', 'mira'));
});

check('meeting duration is 15 to 240 minutes, whole minutes only', () => {
  const dur = (d) => r.meetingCreateSchema.safeParse({ ...meetingBase, durationMinutes: d }).success;
  assert.equal(dur(14), false);
  assert.equal(dur(15), true);
  assert.equal(dur(240), true);
  assert.equal(dur(241), false);
  assert.equal(dur(30.5), false);
});

check('attendees: at most 20 usernames', () => {
  const people = (n) => Array.from({ length: n }, (_, i) => `admin${String(i).padStart(2, '0')}`);
  assert.equal(r.meetingCreateSchema.safeParse({ ...meetingBase, attendees: people(20) }).success, true);
  assert.equal(r.meetingCreateSchema.safeParse({ ...meetingBase, attendees: people(21) }).success, false);
});

check('video link: https only, no credentials, real host name', () => {
  assert.deepEqual(r.checkVideoUrl(undefined), { ok: true, value: null });
  assert.deepEqual(r.checkVideoUrl(''), { ok: true, value: null });
  assert.equal(r.checkVideoUrl('https://meet.example.com/room-42').ok, true);
  assert.equal(r.checkVideoUrl('http://meet.example.com/room').ok, false);
  assert.equal(r.checkVideoUrl('javascript:alert(1)').ok, false);
  assert.equal(r.checkVideoUrl('https://user:pass@meet.example.com/x').ok, false);
  assert.equal(r.checkVideoUrl('https://localhost/room').ok, false);
  assert.equal(r.checkVideoUrl('not a url').ok, false);
});

check('a meeting must start in the future and keeps the organizer once', () => {
  const past = r.planMeeting({ ...meetingBase, startsAt: '2026-10-31T10:00:00Z' }, 'asha', NOW);
  assert.equal(past.ok, false);
  const plan = r.planMeeting({ ...meetingBase, attendees: ['asha', 'ravi', 'ravi'] }, 'asha', NOW);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.value.participants, ['asha', 'ravi']);
  assert.equal(plan.value.endMs - plan.value.startMs, 60 * MIN);
});

check('overlap is half-open: back-to-back meetings do not clash', () => {
  const a = r.spanOf(at('2026-11-02T10:00:00Z'), 60);
  const back = r.spanOf(at('2026-11-02T11:00:00Z'), 30);
  const clash = r.spanOf(at('2026-11-02T10:30:00Z'), 30);
  assert.equal(r.overlaps(a, back), false);
  assert.equal(r.overlaps(a, clash), true);
});

check('conflicts are reported only for the people invited, sorted, with no duplicates', () => {
  const candidate = r.spanOf(at('2026-11-02T10:00:00Z'), 60);
  const busy = [
    { username: 'ravi', ...r.spanOf(at('2026-11-02T10:30:00Z'), 60) },
    { username: 'ravi', ...r.spanOf(at('2026-11-02T10:15:00Z'), 15) },
    { username: 'mira', ...r.spanOf(at('2026-11-02T10:00:00Z'), 60) },
    { username: 'asha', ...r.spanOf(at('2026-11-02T10:00:00Z'), 60) },
  ];
  assert.deepEqual(r.findConflicts(candidate, busy, ['asha', 'ravi']), ['asha', 'ravi']);
  assert.deepEqual(r.findConflicts(candidate, busy, ['sam']), []);
  assert.deepEqual(r.findConflicts(candidate, [], ['asha']), []);
});

check('only the organizer can cancel a meeting', () => {
  assert.equal(r.canCancelMeeting('asha', 'asha'), true);
  assert.equal(r.canCancelMeeting('asha', 'ravi'), false);
});

check('notification preferences default to on and honour explicit switches', () => {
  assert.equal(r.shouldNotify(undefined, 'direct_message', 'email'), true);
  assert.equal(r.shouldNotify({}, 'meeting_invite', 'in_app'), true);
  const prefs = r.preferenceMap([{ kind: 'channel_message', inApp: false, email: true }, { kind: 'retired_kind', inApp: false, email: false }]);
  assert.equal(r.shouldNotify(prefs, 'channel_message', 'in_app'), false);
  assert.equal(r.shouldNotify(prefs, 'channel_message', 'email'), true);
  assert.equal(r.shouldNotify(prefs, 'meeting_invite', 'in_app'), true);
});

check('full preference list has every kind once, in order, with defaults filled', () => {
  const list = r.fullPreferences([{ kind: 'meeting_invite', inApp: false, email: false }]);
  assert.deepEqual(list.map((p) => p.kind), [...r.NOTIFICATION_KINDS]);
  assert.deepEqual(list.find((p) => p.kind === 'meeting_invite'), { kind: 'meeting_invite', inApp: false, email: false });
  assert.deepEqual(list.find((p) => p.kind === 'direct_message'), { kind: 'direct_message', inApp: true, email: true });
});

check('preferences request: each kind at most once, and a known kind only', () => {
  const pref = (kind) => ({ kind, inApp: true, email: false });
  assert.equal(r.preferencesSchema.safeParse({ preferences: [pref('direct_message')] }).success, true);
  assert.equal(r.preferencesSchema.safeParse({ preferences: [pref('direct_message'), pref('direct_message')] }).success, false);
  assert.equal(r.preferencesSchema.safeParse({ preferences: [pref('made_up')] }).success, false);
  assert.equal(r.preferencesSchema.safeParse({ preferences: [] }).success, false);
});

check('activity feed: newest first, capped at 50', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({
    kind: 'message',
    id: `message:${i}`,
    at: new Date(Date.UTC(2026, 10, 1) + i * MIN).toISOString(),
    title: `Item ${i}`,
    detail: null,
  }));
  const feed = r.newestFirst(items, 50);
  assert.equal(feed.length, 50);
  assert.equal(feed[0].title, 'Item 59');
  assert.equal(feed[49].title, 'Item 10');
  assert.equal(r.newestFirst(items, 500).length, 50);
});

check('excerpt collapses whitespace and cuts with an ellipsis', () => {
  assert.equal(r.excerpt('  a \n\n b  '), 'a b');
  const long = r.excerpt('word '.repeat(100), 20);
  assert.equal(long.length, 20);
  assert.equal(long.endsWith('…'), true);
});

console.log(`\n${passed} checks passed`);
