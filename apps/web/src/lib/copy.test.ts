import { describe, expect, it } from 'vitest';
import { auditCopy, createCopy, fill, keepsPlaceholders, placeholderNames } from './copy';

describe('site copy', () => {
  const catalogue = { 'home.title': 'Hello', 'home.greeting': 'Hi {name}' };

  it('uses the built-in text when there is no override', () => {
    expect(createCopy(catalogue).t('home.title')).toBe('Hello');
  });

  it('uses the override when it exists', () => {
    expect(createCopy(catalogue, { 'home.title': 'Welcome' }).t('home.title')).toBe('Welcome');
  });

  it('falls back to the built-in text when an override breaks a placeholder', () => {
    expect(createCopy(catalogue, { 'home.greeting': 'Hey there' }).t('home.greeting', { name: 'Ada' })).toBe('Hi Ada');
  });

  it('fills placeholders and keeps unknown ones visible', () => {
    expect(fill('Hi {name} and {other}', { name: 'Ada' })).toBe('Hi Ada and {other}');
  });

  it('reports and echoes a key that has no built-in line', () => {
    const seen: string[] = [];
    expect(createCopy({}, {}, (k) => seen.push(k)).t('missing.key')).toBe('missing.key');
    expect(seen).toEqual(['missing.key']);
  });

  it('audits unknown keys and broken placeholders', () => {
    expect(auditCopy(catalogue, { 'home.greeting': 'Hi', 'nope.key': 'x' })).toEqual({
      unknownKeys: ['nope.key'],
      brokenPlaceholders: ['home.greeting'],
    });
  });

  it('placeholder helpers compare names, not positions', () => {
    expect(placeholderNames('{b} {a}')).toEqual(['a', 'b']);
    expect(keepsPlaceholders('{a} {b}', '{b} {a}')).toBe(true);
    expect(keepsPlaceholders('{a}', '{a} {b}')).toBe(false);
  });
});
