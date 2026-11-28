/** WCAG 2.2 contrast ratio between two #rrggbb colours. Pure. */

export function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export type PairCheck = { mode: string; text: string; surface: string; ratio: number };

/** Returns every text/surface pair under 4.5:1 (normal text, WCAG 1.4.3 AA). */
export function failingPairs(
  palette: Record<string, Record<string, string>>,
  pairs: Array<[text: string, surface: string]>,
): PairCheck[] {
  const out: PairCheck[] = [];
  for (const [mode, tokens] of Object.entries(palette)) {
    for (const [text, surface] of pairs) {
      const t = tokens[text];
      const s = tokens[surface];
      if (!t || !s) continue;
      const ratio = contrastRatio(t, s);
      if (ratio < 4.5) out.push({ mode, text, surface, ratio });
    }
  }
  return out;
}
