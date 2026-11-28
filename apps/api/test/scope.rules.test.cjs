const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const s = load('scope/scope.rules');

const good = {
  projectName: '  Acme   Portal ',
  goals: ['Reduce manual invoicing', 'reduce manual invoicing', 'Launch in Q1'],
  services: ['Web application development', 'UI/UX design'],
  features: ['Login', 'Invoices'],
  timelineWeeks: 12,
  budgetBand: '15k_50k',
};

test('validateBrief accepts a good brief and normalises it', () => {
  const r = s.validateBrief(good);
  assert.equal(r.ok, true);
  assert.equal(r.brief.projectName, 'Acme Portal');
  assert.deepEqual(r.brief.goals, ['Reduce manual invoicing', 'Launch in Q1']);
});

test('validateBrief reports every problem at once', () => {
  const r = s.validateBrief({ projectName: 'A', goals: [], services: [], features: 'x', timelineWeeks: 2, budgetBand: 'huge' });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 6);
});

test('validateBrief rejects non-objects and non-integer timelines', () => {
  assert.equal(s.validateBrief(null).ok, false);
  assert.equal(s.validateBrief({ ...good, timelineWeeks: 12.5 }).ok, false);
  assert.equal(s.validateBrief({ ...good, timelineWeeks: 200 }).ok, false);
});

test('phaseWeeks covers the whole timeline with the last phase ending on the final week', () => {
  for (const weeks of [4, 7, 12, 52, 104]) {
    const phases = s.phaseWeeks(weeks);
    assert.equal(phases.length, 4);
    assert.equal(phases[0].from, 1);
    assert.equal(phases[phases.length - 1].to, weeks);
    for (let i = 1; i < phases.length; i++) {
      assert.ok(phases[i].from >= phases[i - 1].to, `phases do not overlap at ${weeks}`);
      assert.ok(phases[i].from <= phases[i].to, `phase ${i} is inverted at ${weeks}`);
    }
  }
});

test('generateScope is deterministic and lists every section', () => {
  const brief = s.validateBrief(good).brief;
  const a = s.generateScope(brief);
  const b = s.generateScope(brief);
  assert.deepEqual(a, b);
  assert.deepEqual(
    a.sections.map((x) => x.title),
    ['Goals', 'Services in scope', 'Features', 'Delivery plan', 'Assumptions', 'Exclusions'],
  );
  assert.match(a.summary, /2 services over 12 weeks/);
});

test('generateScope warns when scope and budget do not match', () => {
  const brief = s.validateBrief({
    ...good,
    services: ['A', 'B', 'C'],
    timelineWeeks: 6,
    budgetBand: 'under_5k',
  }).brief;
  const doc = s.generateScope(brief);
  assert.equal(doc.warnings.length, 2);
});

test('polish prompt carries the full scope and forbids changing facts', () => {
  const doc = s.generateScope(s.validateBrief(good).brief);
  const prompt = s.buildPolishPrompt(doc);
  assert.match(prompt, /exactly as given/);
  assert.ok(prompt.includes(doc.title));
  assert.ok(prompt.includes('Web application development'));
});
