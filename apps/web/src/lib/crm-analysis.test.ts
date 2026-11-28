import { describe, expect, it } from 'vitest';
import { reasonKey, segmentBy, summarizeLost, valueBand, type DealRow } from './crm-analysis';

const deal = (over: Partial<DealRow>): DealRow => ({
  id: 1,
  title: 'Deal',
  stage: 'lost',
  valueMinor: 100_000,
  source: 'Referral',
  owner: 'Ravi',
  contactId: 10,
  lostReason: 'Budget',
  updatedAt: '2026-11-01T00:00:00Z',
  ...over,
});

describe('value bands', () => {
  it('places boundary values in the higher band', () => {
    expect(valueBand(4_999_999)).toBe('Under ₹50,000');
    expect(valueBand(5_000_000)).toBe('₹50,000 to under ₹5 lakh');
    expect(valueBand(50_000_000)).toBe('₹5 lakh and above');
  });
});

describe('lost deal summary', () => {
  it('groups reasons regardless of case and spacing', () => {
    expect(reasonKey('  Too  EXPENSIVE ')).toBe('too expensive');
    expect(reasonKey('   ')).toBe('');
  });

  it('counts only lost deals and sorts reasons by frequency', () => {
    const deals = [
      deal({ id: 1, lostReason: 'Budget' }),
      deal({ id: 2, lostReason: ' budget ', valueMinor: 200_000 }),
      deal({ id: 3, lostReason: 'Chose another vendor' }),
      deal({ id: 4, stage: 'won', lostReason: null }),
      deal({ id: 5, lostReason: null }),
    ];
    const s = summarizeLost(deals);
    expect(s.count).toBe(4);
    expect(s.valueMinor).toBe(100_000 + 200_000 + 100_000 + 100_000);
    expect(s.reasons[0].count).toBe(2);
    expect(s.reasons[0].dealIds).toEqual([1, 2]);
    expect(s.reasons.some((r) => r.reason === 'No reason recorded')).toBe(true);
  });
});

describe('segments', () => {
  it('counts each contact once per segment and sorts by value', () => {
    const deals = [
      deal({ id: 1, stage: 'new', source: 'Website', contactId: 5, valueMinor: 300_000 }),
      deal({ id: 2, stage: 'won', source: 'Website', contactId: 5, valueMinor: 100_000 }),
      deal({ id: 3, stage: 'new', source: null, contactId: 6, valueMinor: 50_000 }),
    ];
    const segs = segmentBy(deals, 'source');
    expect(segs[0].label).toBe('Website');
    expect(segs[0].contactIds).toEqual([5]);
    expect(segs[0].count).toBe(2);
    expect(segs[1].label).toBe('Unknown source');
  });
});
