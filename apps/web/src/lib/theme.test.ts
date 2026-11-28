import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE, hexToTriplet, themeFromStored, themeToCss } from './theme';

describe('theme to CSS', () => {
  it('an empty theme writes nothing', () => {
    expect(themeToCss({ version: 1, light: {}, dark: {} })).toBe('');
  });

  it('a brand color becomes an RGB variable and rebuilds the brand gradient', () => {
    const css = themeToCss({ version: 1, light: { 'brand-primary': '#0b1f3a' }, dark: {} });
    expect(css).toContain('--brand-primary: 11 31 58;');
    expect(css).toContain('--gradient-brand: linear-gradient(120deg, #0b1f3a 0%');
    expect(css).not.toContain('@media (prefers-color-scheme: dark)');
  });

  it('dark overrides apply on an explicit dark choice and to the OS dark preference', () => {
    const css = themeToCss({ version: 1, light: {}, dark: { 'bg-base': '#000000' } });
    expect(css).toContain('html:root[data-theme="dark"] {');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain('html:root:not([data-theme="light"])');
  });

  it('only known token names and valid colors reach the output', () => {
    const css = themeToCss({
      version: 1,
      light: { 'brand-primary': 'red; } body { display: none', 'evil-token': '#ffffff' },
      dark: {},
    });
    expect(css).not.toContain('display');
    expect(css).not.toContain('evil-token');
  });

  it('fonts, radius and width use the allowed stacks and bounds', () => {
    const css = themeToCss({ version: 1, light: {}, dark: {}, fonts: { body: 'georgia' }, radius: 8, containerWidth: 1100 });
    expect(css).toContain('--font-body: Georgia');
    expect(css).toContain('--site-radius: 8px;');
    expect(css).toContain('--site-container: 1100px;');
  });

  it('out-of-range sizes are dropped rather than written', () => {
    const css = themeToCss({ version: 1, light: {}, dark: {}, radius: 99, containerWidth: 50 });
    expect(css).toBe('');
  });

  it('a stored site with the old primaryColor migrates to the brand color in both modes', () => {
    expect(themeFromStored({ primaryColor: '#0b1f3a' })).toEqual({
      version: 1,
      light: { 'brand-primary': '#0b1f3a' },
      dark: { 'brand-primary': '#0b1f3a' },
    });
  });

  it('a missing theme gives the empty theme', () => {
    expect(themeFromStored(undefined)).toEqual({ version: 1, light: {}, dark: {} });
  });

  it('the editor palette covers both modes', () => {
    expect(Object.keys(DEFAULT_PALETTE.light)).toHaveLength(24);
    expect(Object.keys(DEFAULT_PALETTE.dark)).toHaveLength(24);
    expect(hexToTriplet('#ffffff')).toBe('255 255 255');
  });
});
