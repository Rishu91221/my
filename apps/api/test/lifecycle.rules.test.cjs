// Customer lifecycle rules (blueprint section 27).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const L = load('lifecycle/lifecycle.rules');

test('forward move goes one stage at a time', () => {
  assert.equal(L.canTransition('discover', 'explore').ok, true);
  assert.equal(L.canTransition('discover', 'consult').ok, false);
});

test('moving back needs a reason of at least 5 characters', () => {
  assert.equal(L.canTransition('propose', 'qualify').ok, false);
  assert.equal(L.canTransition('propose', 'qualify', 'abcd').ok, false);
  assert.equal(L.canTransition('propose', 'qualify', 'scope changed').ok, true);
});

test('grow may return to propose without a reason', () => {
  assert.equal(L.canTransition('grow', 'propose').ok, true);
});

test('same stage is refused', () => {
  assert.equal(L.canTransition('execute', 'execute').ok, false);
});

test('quote.sent moves a discovering contact forward to propose only from before propose', () => {
  assert.equal(L.forwardStageForEvent('consult', 'quote.sent'), 'propose');
  assert.equal(L.forwardStageForEvent('propose', 'quote.sent'), null);
  assert.equal(L.forwardStageForEvent('execute', 'quote.sent'), null);
});

test('events never move a subject backwards', () => {
  assert.equal(L.forwardStageForEvent('contract', 'lead.qualified'), null);
});

test('unknown events do nothing', () => {
  assert.equal(L.forwardStageForEvent('discover', 'made.up'), null);
});

test('quote.accepted moves to contract and project.created to onboard', () => {
  assert.equal(L.forwardStageForEvent('propose', 'quote.accepted'), 'contract');
  assert.equal(L.forwardStageForEvent('contract', 'project.created'), 'onboard');
});

test('isStage accepts only the twelve stages', () => {
  assert.equal(L.isStage('grow'), true);
  assert.equal(L.isStage('archived'), false);
  assert.equal(L.STAGES.length, 12);
});

test('every event the services now fire moves a contact forward from the stage before it', () => {
  assert.equal(L.forwardStageForEvent('onboard', 'project.started'), 'execute');
  assert.equal(L.forwardStageForEvent('execute', 'project.delivered'), 'deliver');
  assert.equal(L.forwardStageForEvent('discover', 'ticket.opened'), 'support');
  assert.equal(L.forwardStageForEvent('execute', 'milestone.approved'), 'approve');
});
