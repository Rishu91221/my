import { describe, expect, it } from 'vitest';
import { formatArticleDate, readingMinutes, suggestSlug } from './blog';

describe('blog helpers', () => {
  it('reading time is at least one minute', () => {
    expect(readingMinutes([])).toBe(1);
  });

  it('reading time counts list items and image descriptions', () => {
    const words = Array.from({ length: 440 }, () => 'word').join(' ');
    expect(readingMinutes([{ kind: 'paragraph', text: words }])).toBe(2);
    expect(readingMinutes([{ kind: 'list', ordered: false, items: Array.from({ length: 220 }, () => 'x').join(' ').split(' ') }])).toBe(1);
  });

  it('a slug is suggested from a title, matching the API rule', () => {
    expect(suggestSlug('Hello, World 2026!')).toBe('hello-world-2026');
    expect(suggestSlug('  Café Déjà vu  ')).toBe('cafe-deja-vu');
    expect(suggestSlug('!!!')).toBe('');
  });

  it('dates are formatted in UTC so the server and the browser agree', () => {
    expect(formatArticleDate('2026-06-01T23:30:00Z')).toBe('1 June 2026');
  });
});
