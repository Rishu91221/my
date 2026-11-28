/**
 * Unit checks for consultation booking rules (blueprint section 5).
 * Run: node scripts/unit-phase11.cjs
 * Needs the devDependency "typescript" (from npm ci) for transpiling the TS source.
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

const rules = load('consultations/consultations.rules');
const { validateSlot, canTransition, istParts } = rules;

// Calendar anchor: 2026-11-28 is a Saturday, so 2026-11-30 is Monday.
const now = new Date('2026-11-28T12:00:00+05:30');
const at = (iso) => new Date(iso);
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

check('a Monday 10:00 IST slot is bookable', () => {
  assert.equal(validateSlot(at('2026-11-30T10:00:00+05:30'), now), null);
});

check('the last slot, 17:30 IST, is bookable because it ends at 18:00', () => {
  assert.equal(validateSlot(at('2026-11-30T17:30:00+05:30'), now), null);
});

check('18:00 IST is refused because the slot would end after the day', () => {
  assert.match(validateSlot(at('2026-11-30T18:00:00+05:30'), now), /10:00 and 18:00/);
});

check('09:30 IST is refused, before the day starts', () => {
  assert.match(validateSlot(at('2026-11-30T09:30:00+05:30'), now), /10:00 and 18:00/);
});

check('10:15 IST is refused because it is off the 30-minute grid', () => {
  assert.match(validateSlot(at('2026-11-30T10:15:00+05:30'), now), /hour or half hour/);
});

check('a slot with seconds is refused', () => {
  assert.match(validateSlot(at('2026-11-30T10:00:30+05:30'), now), /hour or half hour/);
});

check('a Saturday slot is refused', () => {
  assert.match(validateSlot(at('2026-12-05T11:00:00+05:30'), now), /Monday to Friday/);
});

check('a Sunday slot is refused', () => {
  assert.match(validateSlot(at('2026-11-29T10:00:00+05:30'), now), /Monday to Friday/);
});

check('a slot less than 4 hours away is refused', () => {
  const soon = at('2026-11-30T08:00:00+05:30');
  assert.match(validateSlot(at('2026-11-30T10:00:00+05:30'), soon), /4 hours/);
});

check('a slot more than 30 days away is refused', () => {
  assert.match(validateSlot(at('2027-01-04T10:00:00+05:30'), now), /30 days/);
});

check('an invalid date is refused', () => {
  assert.match(validateSlot(new Date('not a date'), now), /not a valid date/);
});

check('IST is used, not the host zone: 04:30 UTC is 10:00 IST on a Monday', () => {
  const p = istParts(at('2026-11-30T04:30:00Z'));
  assert.equal(p.weekday, 1);
  assert.equal(p.minuteOfDay, 600);
});

check('requested can move to confirmed or cancelled', () => {
  assert.equal(canTransition('requested', 'confirmed'), true);
  assert.equal(canTransition('requested', 'cancelled'), true);
});

check('requested cannot jump straight to completed', () => {
  assert.equal(canTransition('requested', 'completed'), false);
});

check('completed and cancelled are terminal', () => {
  assert.equal(canTransition('completed', 'confirmed'), false);
  assert.equal(canTransition('cancelled', 'requested'), false);
});

check('an unknown status is refused', () => {
  assert.equal(canTransition('bogus', 'confirmed'), false);
  assert.equal(canTransition('requested', 'bogus'), false);
});

console.log(`\n${passed} checks passed`);
