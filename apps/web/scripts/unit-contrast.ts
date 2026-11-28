// WCAG 2.2 AA contrast check for the colour tokens in src/app/globals.css.
// Text needs 4.5:1 against its background (blueprint section 30). Run: node --experimental-strip-types scripts/unit-contrast.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

function tokensIn(selector: string): Record<string, [number, number, number]> {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `selector ${selector} not found in globals.css`);
  const end = css.indexOf('}', start);
  const block = css.slice(start, end);
  const out: Record<string, [number, number, number]> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*(\d+)\s+(\d+)\s+(\d+);/g)) {
    out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return out;
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text tokens and the surfaces they are read on.
const TEXT = ['text-primary', 'text-secondary', 'text-muted', 'text-link'];
const SURFACES = ['bg-base', 'bg-surface', 'bg-elevated'];
// Filled controls: white label on the brand colour (Button primary and similar).
const FILLED = [['text-on-brand', 'brand-primary']] as const;

const themes = {
  light: tokensIn(':root'),
  dark: tokensIn('[data-theme="dark"]'),
};

let checks = 0;
const failures: string[] = [];

for (const [name, t] of Object.entries(themes)) {
  for (const text of TEXT) {
    for (const surface of SURFACES) {
      checks += 1;
      const r = ratio(t[text], t[surface]);
      if (r < 4.5) failures.push(`${name}: ${text} on ${surface} is ${r.toFixed(2)}:1 (need 4.5)`);
    }
  }
  for (const [fg, bg] of FILLED) {
    checks += 1;
    const r = ratio(t[fg], t[bg]);
    if (r < 4.5) failures.push(`${name}: ${fg} on ${bg} is ${r.toFixed(2)}:1 (need 4.5)`);
  }
}

if (failures.length > 0) {
  console.error('Contrast failures:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log(`${checks} contrast checks passed (WCAG AA, 4.5:1)`);
