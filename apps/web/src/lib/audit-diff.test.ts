import { describe, expect, it } from 'vitest';
import { diffAuditValues, formatAuditValue } from './audit-diff';

describe('formatAuditValue', () => {
  it('shows missing, null, strings, numbers and objects clearly', () => {
    expect(formatAuditValue(undefined)).toBe('—');
    expect(formatAuditValue(null)).toBe('null');
    expect(formatAuditValue('Hello')).toBe('Hello');
    expect(formatAuditValue(42)).toBe('42');
    expect(formatAuditValue(false)).toBe('false');
    expect(formatAuditValue({ a: 1 })).toBe('{"a":1}');
  });
});

describe('diffAuditValues', () => {
  it('marks only the fields whose value changed', () => {
    const rows = diffAuditValues({ title: 'Old', body: 'same' }, { title: 'New', body: 'same' });
    expect(rows).toEqual([
      { field: 'body', before: 'same', after: 'same', changed: false },
      { field: 'title', before: 'Old', after: 'New', changed: true },
    ]);
  });

  it('lists a field that exists on one side only', () => {
    const rows = diffAuditValues({ publishedAt: null }, { publishedAt: '2026-11-28T10:00:00Z', slug: 'x' });
    const published = rows.find((r) => r.field === 'publishedAt');
    const slug = rows.find((r) => r.field === 'slug');
    expect(published).toEqual({ field: 'publishedAt', before: 'null', after: '2026-11-28T10:00:00Z', changed: true });
    expect(slug).toEqual({ field: 'slug', before: '—', after: 'x', changed: true });
  });

  it('returns nothing when neither side has values (rows recorded before migration 0017)', () => {
    expect(diffAuditValues(null, null)).toEqual([]);
    expect(diffAuditValues(undefined, undefined)).toEqual([]);
  });

  it('treats arrays and non-object values as empty rather than crashing', () => {
    expect(diffAuditValues(['x'], 'y')).toEqual([]);
  });

  it('sorts fields so the table order is stable', () => {
    const rows = diffAuditValues({ z: 1, a: 1 }, { m: 2 });
    expect(rows.map((r) => r.field)).toEqual(['a', 'm', 'z']);
  });
});
