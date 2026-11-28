// Channel spend and ROI, nurturing steps, and per-employee schedules (blueprint sections 10 and 15).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const m = load('marketing/marketing.rules');
const n = load('marketing/nurture.rules');
const p = load('workforce/people.rules');
const DAY = 86400000;
const TENANT = { timeZone: 'UTC', startMinute: 540, graceMinutes: 10 };

test('spend entry accepts a valid month and a whole amount', () => {
  assert.equal(m.validateChannelSpend({ channel: 'email', period: '2026-03', spendMinor: 10000 }).ok, true);
});

test('spend entry refuses an unknown channel, a bad month and bad amounts', () => {
  assert.equal(m.validateChannelSpend({ channel: 'tv', period: '2026-03', spendMinor: 1 }).ok, false);
  assert.equal(m.validateChannelSpend({ channel: 'sms', period: '2026-13', spendMinor: 1 }).ok, false);
  assert.equal(m.validateChannelSpend({ channel: 'sms', period: '2026-03', spendMinor: -1 }).ok, false);
  assert.equal(m.validateChannelSpend({ channel: 'sms', period: '2026-03', spendMinor: 1.5 }).ok, false);
});

test('a range of months sums per channel before ROI is taken', () => {
  const summed = m.sumByChannel([
    { channel: 'email', spendMinor: 10000, revenueMinor: 0 },
    { channel: 'email', spendMinor: 10000, revenueMinor: 0 },
    { channel: 'sms', spendMinor: 5000, revenueMinor: 0 },
  ]);
  assert.equal(summed.find((r) => r.channel === 'email').spendMinor, 20000);
});

test('contact channel is the source of the earliest lead, lower-cased, and null when missing', () => {
  const map = m.firstChannelByContact([
    { contactId: 7, utmSource: 'SMS', createdAt: new Date('2026-02-10T00:00:00Z') },
    { contactId: 7, utmSource: 'email', createdAt: new Date('2026-01-01T00:00:00Z') },
    { contactId: 8, utmSource: '  ', createdAt: new Date('2026-01-01T00:00:00Z') },
    { contactId: null, utmSource: 'email', createdAt: new Date('2026-01-01T00:00:00Z') },
  ]);
  assert.equal(map.get(7), 'email');
  assert.equal(map.get(8), null);
  assert.equal(map.has(null), false);
});

test('revenue groups by channel and keeps unlinked revenue as unattributed', () => {
  const rows = m.revenueByChannel([
    { channel: 'email', totalMinor: 15000 },
    { channel: 'email', totalMinor: 5000 },
    { channel: null, totalMinor: 9000 },
    { channel: 'sms', totalMinor: -4 },
  ]);
  assert.equal(rows.find((r) => r.channel === 'email').revenueMinor, 20000);
  assert.equal(rows.find((r) => r.channel === 'unattributed').revenueMinor, 9000);
  assert.equal(rows.find((r) => r.channel === 'sms').revenueMinor, 0);
});

test('a channel with spend and attributed revenue gives an ROI', () => {
  const [r] = m.channelReturns([{ channel: 'email', spendMinor: 10000, revenueMinor: 25000 }]);
  assert.equal(r.roiPct, 150);
});

test('the month range ends on the last instant of the month, including leap February', () => {
  assert.equal(m.monthRangeEnd('2026-02').toISOString(), '2026-02-28T23:59:59.999Z');
  assert.equal(m.monthRangeEnd('2028-02').toISOString(), '2028-02-29T23:59:59.999Z');
});

test('adding a month clamps to the end of a shorter month', () => {
  const sub = load('sales/subscription.rules');
  assert.equal(sub.addInterval('2026-01-31', 'month'), '2026-02-28');
  assert.equal(sub.addInterval('2028-01-31', 'month'), '2028-02-29');
});

test('adding a year rolls over and clamps a leap day', () => {
  const sub = load('sales/subscription.rules');
  assert.equal(sub.addInterval('2028-02-29', 'year'), '2029-02-28');
  assert.equal(sub.addInterval('2026-12-15', 'month'), '2027-01-15');
});

test('a subscription needs a contact, a plan, a whole amount, a known interval and a real date', () => {
  const sub = load('sales/subscription.rules');
  const good = { contactId: 3, planName: 'Support', amountMinor: 9900, interval: 'month', currentPeriodEnd: '2026-12-31' };
  assert.equal(sub.validateSubscription(good).ok, true);
  assert.equal(sub.validateSubscription({ ...good, contactId: 0 }).ok, false);
  assert.equal(sub.validateSubscription({ ...good, planName: '' }).ok, false);
  assert.equal(sub.validateSubscription({ ...good, amountMinor: 1.2 }).ok, false);
  assert.equal(sub.validateSubscription({ ...good, interval: 'week' }).ok, false);
  assert.equal(sub.validateSubscription({ ...good, currentPeriodEnd: '2026-02-30' }).ok, false);
});

test('nurture step accepts whole delay days, a subject and a body', () => {
  assert.equal(n.validateNurtureStep({ delayDays: 3, subject: 'Hello', body: 'Body' }).ok, true);
});

test('nurture step refuses fractional or out-of-range delays and empty text', () => {
  assert.equal(n.validateNurtureStep({ delayDays: 1.5, subject: 'Hi', body: 'Body' }).ok, false);
  assert.equal(n.validateNurtureStep({ delayDays: -1, subject: 'Hi', body: 'Body' }).ok, false);
  assert.equal(n.validateNurtureStep({ delayDays: 366, subject: 'Hi', body: 'Body' }).ok, false);
  assert.equal(n.validateNurtureStep({ delayDays: 1, subject: '   ', body: 'Body' }).ok, false);
  assert.equal(n.validateNurtureStep({ delayDays: 1, subject: 'Hi', body: 'x'.repeat(5001) }).ok, false);
});

test('the first step is due its own delay after enrolment, and none when there are no steps', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  assert.equal(n.firstDueAt(t0, [2, 7]).getTime(), t0.getTime() + 2 * DAY);
  assert.equal(n.firstDueAt(t0, []), null);
});

test('after a middle step the next is due its delay after this send', () => {
  const sent = new Date('2026-01-10T00:00:00Z');
  const r = n.nextAfterSend({ sentPosition: 0, stepDelaysDays: [0, 5, 9], sentAt: sent });
  assert.equal(r.status, 'active');
  assert.equal(r.nextStep, 1);
  assert.equal(r.nextDueAt.getTime(), sent.getTime() + 5 * DAY);
});

test('after the last step the sequence completes with nothing due', () => {
  const r = n.nextAfterSend({ sentPosition: 2, stepDelaysDays: [0, 5, 9], sentAt: new Date() });
  assert.equal(r.status, 'completed');
  assert.equal(r.nextDueAt, null);
});

test('an employee schedule override accepts minutes 0 to 1439 and grace 0 to 120, and nulls', () => {
  assert.equal(p.validateEmployeeSchedule({ startMinute: 600, graceMinutes: 5 }).ok, true);
  assert.equal(p.validateEmployeeSchedule({ startMinute: null, graceMinutes: null }).ok, true);
  assert.equal(p.validateEmployeeSchedule({ startMinute: 1440, graceMinutes: 5 }).ok, false);
  assert.equal(p.validateEmployeeSchedule({ startMinute: 600, graceMinutes: 121 }).ok, false);
});

test('effective schedule uses the override field by field and the tenant value otherwise', () => {
  const onlyStart = p.effectiveSchedule(TENANT, { startMinute: 600, graceMinutes: null });
  assert.equal(onlyStart.startMinute, 600);
  assert.equal(onlyStart.graceMinutes, 10);
  assert.equal(p.effectiveSchedule(TENANT, undefined).startMinute, 540);
});

test('a renewal reminder is due inside the 14-day window and not outside it', () => {
  const sub = load('sales/subscription.rules');
  const base = { status: 'active', currentPeriodEnd: '2026-12-10', reminderSentFor: null };
  assert.equal(sub.reminderDue(base, '2026-11-26'), true);   // 14 days before
  assert.equal(sub.reminderDue(base, '2026-11-25'), false);  // 15 days before
  assert.equal(sub.reminderDue(base, '2026-12-10'), true);   // the end day itself
  assert.equal(sub.reminderDue(base, '2026-12-11'), false);  // already past
});

test('a reminder is sent once per period end, and a cancelled subscription gets none', () => {
  const sub = load('sales/subscription.rules');
  const sent = { status: 'active', currentPeriodEnd: '2026-12-10', reminderSentFor: '2026-12-10' };
  assert.equal(sub.reminderDue(sent, '2026-12-01'), false);
  assert.equal(sub.reminderDue({ status: 'cancelled', currentPeriodEnd: '2026-12-10', reminderSentFor: null }, '2026-12-01'), false);
  // after a renewal the next period end is new, so its reminder is due again
  assert.equal(sub.reminderDue({ status: 'active', currentPeriodEnd: '2027-01-10', reminderSentFor: '2026-12-10' }, '2026-12-28'), true);
});

test('the reminder window crosses a month and a year boundary', () => {
  const sub = load('sales/subscription.rules');
  assert.equal(sub.reminderDue({ status: 'active', currentPeriodEnd: '2027-01-05', reminderSentFor: null }, '2026-12-25'), true);
});
