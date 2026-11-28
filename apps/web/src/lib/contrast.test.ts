import { describe, expect, it } from 'vitest';
import { contrastRatio, failingPairs } from './contrast';
import { DEFAULT_PALETTE } from './theme';

const SURFACES = ['bg-base', 'bg-surface', 'bg-elevated', 'bg-sunken'];
/** Text tokens and brand colours that are used as text on the page surfaces. */
const TEXT_ON_SURFACE: Array<[string, string]> = [
  ...['text-primary', 'text-secondary', 'text-muted', 'text-link'].flatMap((t) => SURFACES.map((s): [string, string] => [t, s])),
  ...['brand-success', 'brand-warning', 'brand-danger', 'brand-info'].flatMap((t) => SURFACES.map((s): [string, string] => [t, s])),
];

describe('contrast', () => {
  it('matches the WCAG reference value for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
  });

  it('every text and brand-text colour on the page surfaces meets 4.5:1 in both modes', () => {
    expect(failingPairs(DEFAULT_PALETTE, TEXT_ON_SURFACE)).toEqual([]);
  });

  it('white text on the light-mode brand fills meets 4.5:1', () => {
    const light = DEFAULT_PALETTE.light;
    for (const fill of ['brand-primary', 'brand-accent', 'brand-success', 'brand-warning', 'brand-danger', 'brand-info']) {
      expect(contrastRatio(light['text-on-brand'], light[fill]), fill).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white text on every brand fill meets 4.5:1 in both modes (fills are separate tokens)', () => {
    for (const mode of ['light', 'dark'] as const) {
      const tokens = DEFAULT_PALETTE[mode];
      for (const fill of ['brand-primary', 'brand-accent-fill', 'brand-success-fill', 'brand-warning-fill', 'brand-danger-fill', 'brand-info-fill']) {
        expect(contrastRatio(tokens['text-on-brand'], tokens[fill]), `${mode} ${fill}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('the gradient end colours used under white text meet 4.5:1 in dark mode', () => {
    expect(contrastRatio('#ffffff', '#7c3aed')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#ffffff', '#0e7490')).toBeGreaterThanOrEqual(4.5);
  });
});
