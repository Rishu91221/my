import { describe, expect, it } from 'vitest';
import {
  MAX_VIEWS, parseFilters, parseStoredViews, removeView, serializeFilters, upsertView, validateViewName,
} from './saved-views';
import type { SavedView } from './saved-views';

describe('validateViewName', () => {
  it('trims and collapses spaces', () => {
    expect(validateViewName('  Live   redirects ')).toEqual({ ok: true, value: 'Live redirects' });
  });

  it('refuses empty and over-long names', () => {
    expect(validateViewName('   ').ok).toBe(false);
    expect(validateViewName('x'.repeat(41)).ok).toBe(false);
  });
});

describe('upsertView', () => {
  it('replaces a view with the same name, ignoring case', () => {
    const start: SavedView[] = [{ name: 'Off', filters: { status: 'inactive' } }];
    const result = upsertView(start, { name: 'off', filters: { status: 'active' } });
    if (!result.ok) throw new Error('expected ok');
    expect(result.value).toEqual([{ name: 'off', filters: { status: 'active' } }]);
  });

  it('refuses a new view past the limit but still allows replacing one', () => {
    const full: SavedView[] = Array.from({ length: MAX_VIEWS }, (_, i) => ({ name: `v${i}`, filters: {} }));
    expect(upsertView(full, { name: 'extra', filters: {} }).ok).toBe(false);
    expect(upsertView(full, { name: 'v0', filters: { q: 'x' } }).ok).toBe(true);
  });
});

describe('removeView', () => {
  it('removes by name, ignoring case', () => {
    expect(removeView([{ name: 'Live', filters: {} }, { name: 'Off', filters: {} }], 'live')).toEqual([{ name: 'Off', filters: {} }]);
  });
});

describe('serializeFilters and parseFilters', () => {
  it('sorts keys and drops empty values, so equal filters give equal URLs', () => {
    expect(serializeFilters({ status: 'active', q: '', z: 'last' })).toBe('status=active&z=last');
  });

  it('reads only keys on the allow-list', () => {
    expect(parseFilters('?q=seo&evil=1&status=off', ['q', 'status'])).toEqual({ q: 'seo', status: 'off' });
  });
});

describe('parseStoredViews', () => {
  it('returns nothing for missing, invalid or non-list data', () => {
    expect(parseStoredViews(null)).toEqual([]);
    expect(parseStoredViews('not json')).toEqual([]);
    expect(parseStoredViews('{"name":"x"}')).toEqual([]);
  });

  it('skips bad entries, drops duplicate names and unsafe filter keys', () => {
    const raw = JSON.stringify([
      { name: 'Good', filters: { q: 'seo', 'bad key!': 'x' } },
      { name: 'good', filters: {} },
      { name: '', filters: {} },
      42,
      { name: 'Also good', filters: { status: 'on' } },
    ]);
    expect(parseStoredViews(raw)).toEqual([
      { name: 'Good', filters: { q: 'seo' } },
      { name: 'Also good', filters: { status: 'on' } },
    ]);
  });
});
