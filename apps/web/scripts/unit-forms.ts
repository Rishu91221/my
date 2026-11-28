// Pure checks for src/lib/forms.ts, plus drift checks against the API source.
// Run: node --experimental-strip-types scripts/unit-forms.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXPENSE_CATEGORIES, WORKFLOW_ACTIONS, WORKFLOW_OPS, WORKFLOW_TRIGGERS,
  buildWorkflow, coerceValue, paiseToRupeesText, toPaise, type WorkflowDraft,
} from '../src/lib/forms.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

/** Pulls a string array literal out of an API source file, e.g. `export const TRIGGERS = [ 'a', 'b' ] as const;`. */
function apiList(relative: string, name: string): string[] {
  const src = readFileSync(new URL(`../../api/src/${relative}`, import.meta.url), 'utf8');
  const m = src.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`));
  assert.ok(m, `could not find ${name} in ${relative}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

const draft = (over: Partial<WorkflowDraft> = {}): WorkflowDraft => ({
  name: 'Chase overdue invoices',
  trigger: 'invoice.overdue',
  conditions: [],
  actions: [{ type: 'notify', to: '', title: 'Invoice overdue', subject: '', body: '', assignee: '' }],
  ...over,
});

check('toPaise converts rupees to whole paise and treats blank as zero', () => {
  assert.equal(toPaise('1500'), 150000);
  assert.equal(toPaise('12.5'), 1250);
  assert.equal(toPaise('0.07'), 7);
  assert.equal(toPaise(''), 0);
  assert.equal(toPaise('  42  '), 4200);
});

check('toPaise refuses signs, letters, extra decimals and separators', () => {
  for (const bad of ['-5', '1.234', 'abc', '1,000', '1e3', '.5']) assert.equal(toPaise(bad), null, `accepted ${bad}`);
});

check('paiseToRupeesText round-trips with toPaise', () => {
  assert.equal(paiseToRupeesText(150075), '1500.75');
  assert.equal(toPaise(paiseToRupeesText(150075)), 150075);
});

check('coerceValue keeps numbers and booleans typed and leaves other text alone', () => {
  assert.equal(coerceValue('5'), 5);
  assert.equal(coerceValue('-2.5'), -2.5);
  assert.equal(coerceValue('true'), true);
  assert.equal(coerceValue('Hot'), 'Hot');
});

check('a valid notify workflow builds the definition the API expects', () => {
  const r = buildWorkflow(draft({ conditions: [{ field: 'invoice.daysOverdue', op: 'gte', value: '30' }] }));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.definition, {
    trigger: 'invoice.overdue',
    conditions: [{ field: 'invoice.daysOverdue', op: 'gte', value: 30 }],
    actions: [{ type: 'notify', params: { to: 'owner', title: 'Invoice overdue' } }],
  });
});

check('"in" conditions split on commas into typed values', () => {
  const r = buildWorkflow(draft({ conditions: [{ field: 'lead.source', op: 'in', value: 'web, referral,' }] }));
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.definition.conditions[0].value, ['web', 'referral']);
});

check('every problem is reported together, not one at a time', () => {
  const r = buildWorkflow({
    name: 'x',
    trigger: 'nope',
    conditions: [{ field: '', op: 'bad', value: '' }],
    actions: [{ type: 'send_email', to: 'not-an-email', title: '', subject: '', body: '', assignee: '' }],
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.length >= 6, `only ${r.errors.length} errors: ${r.errors.join(' | ')}`);
});

check('a workflow with no actions is refused', () => {
  assert.equal(buildWorkflow(draft({ actions: [] })).ok, false);
});

check('the name must be within the length limits after trimming', () => {
  assert.equal(buildWorkflow(draft({ name: '   a   ' })).ok, false);
  assert.equal(buildWorkflow(draft({ name: 'Ok name' })).ok, true);
});

check('send_email needs a valid recipient, subject and body and keeps them', () => {
  const ok = buildWorkflow(draft({ actions: [{ type: 'send_email', to: ' client@example.com ', title: '', subject: 'Hello', body: 'Body text', assignee: '' }] }));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.definition.actions[0].params, { to: 'client@example.com', subject: 'Hello', body: 'Body text' });
  assert.equal(buildWorkflow(draft({ actions: [{ type: 'send_email', to: 'client@example.com', title: '', subject: '', body: 'x', assignee: '' }] })).ok, false);
});

check('create_task keeps an optional assignee only when one is given', () => {
  const r = buildWorkflow(draft({ actions: [{ type: 'create_task', to: '', title: 'Call client', subject: '', body: '', assignee: '' }] }));
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.definition.actions[0].params, { title: 'Call client' });
});

check('the trigger, operator, action and category lists match the API source', () => {
  assert.deepEqual([...WORKFLOW_TRIGGERS], apiList('workflows/workflow.rules.ts', 'TRIGGERS'));
  assert.deepEqual([...WORKFLOW_ACTIONS], apiList('workflows/workflow.rules.ts', 'ACTION_TYPES'));
  assert.deepEqual([...WORKFLOW_OPS], apiList('common/conditions.ts', 'OPS'));
  assert.deepEqual([...EXPENSE_CATEGORIES], apiList('finance/finance.math.ts', 'EXPENSE_CATEGORIES'));
});

console.log(`\n${passed} checks passed`);
