import { describe, expect, it } from 'vitest';
import { cleanUtmValue, parseUtm, pickFirstVisit, readStored, referralFromSearch, sanitizeUtm } from './utm';

describe('utm capture', () => {
  it('keeps only the five standard parameters, lower-cased', () => {
    expect(parseUtm('?utm_source=Google&utm_medium=CPC&gclid=abc&utm_term=')).toEqual({
      utm_source: 'google',
      utm_medium: 'cpc',
    });
  });

  it('rejects unsafe values', () => {
    expect(cleanUtmValue('<img src=x>')).toBeUndefined();
    expect(sanitizeUtm({ utm_campaign: '<b>x</b>' })).toEqual({});
  });

  it('keeps the first-visit record over a later campaign', () => {
    const first = { utm_source: 'linkedin' };
    expect(pickFirstVisit(first, { utm_source: 'google' })).toEqual(first);
  });

  it('stores an incoming campaign when nothing is stored, and ignores visits with no UTM', () => {
    expect(pickFirstVisit(null, { utm_source: 'google' })).toEqual({ utm_source: 'google' });
    expect(pickFirstVisit(null, {})).toBeNull();
  });

  it('treats malformed storage as empty', () => {
    expect(readStored('not json')).toBeNull();
    expect(readStored('{"utm_source":"<x>"}')).toBeNull();
    expect(readStored(null)).toBeNull();
  });

  it('reads a referral code only when it has the right shape', () => {
    expect(referralFromSearch('?ref=ab12cd34')).toBe('AB12CD34');
    expect(referralFromSearch('?ref=<script>')).toBeUndefined();
    expect(referralFromSearch('?utm_source=x')).toBeUndefined();
  });
});
