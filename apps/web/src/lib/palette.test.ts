import { describe, expect, it } from 'vitest';
import { ADMIN_COMMANDS, filterCommands, moveIndex } from './palette';

describe('moveIndex', () => {
  it('wraps at both ends', () => {
    expect(moveIndex(0, -1, 5)).toBe(4);
    expect(moveIndex(4, 1, 5)).toBe(0);
    expect(moveIndex(2, 1, 5)).toBe(3);
  });

  it('is zero for an empty list', () => {
    expect(moveIndex(0, 1, 0)).toBe(0);
  });
});

describe('filterCommands', () => {
  it('returns every page for an empty query', () => {
    expect(filterCommands('   ', ADMIN_COMMANDS)).toEqual(ADMIN_COMMANDS);
  });

  it('ranks a label that starts with the query first', () => {
    const results = filterCommands('crm', ADMIN_COMMANDS);
    expect(results[0].id).toBe('crm');
  });

  it('finds a page by one of its keywords', () => {
    expect(filterCommands('redirect', ADMIN_COMMANDS).map((c) => c.id)).toEqual(['seo']);
  });

  it('requires every typed word to match', () => {
    expect(filterCommands('cms publish', ADMIN_COMMANDS).map((c) => c.id)).toEqual(['cms']);
    expect(filterCommands('cms payroll', ADMIN_COMMANDS)).toEqual([]);
  });

  it('is case-insensitive and ignores extra spaces', () => {
    expect(filterCommands('  SEO  ', ADMIN_COMMANDS)[0].id).toBe('seo');
  });

  it('gives an empty list when nothing matches', () => {
    expect(filterCommands('zzz-no-such-page', ADMIN_COMMANDS)).toEqual([]);
  });
});
