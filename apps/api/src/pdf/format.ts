/** Shared formatting for documents. Pure functions. Money is integer paise; output uses the INR symbol letters, not the rupee glyph, because the standard PDF fonts cannot draw it. */

const IST_OFFSET_MS = 330 * 60_000;

export function formatMoney(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor) / 100;
  const body = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}INR ${body}`;
}

/** Calendar date in India time, as YYYY-MM-DD. Null in, null out. */
export function formatDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Splits long text into lines of at most `maxChars` characters, breaking at spaces where possible. */
export function wrapText(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    if (paragraph.trim() === '') {
      out.push('');
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
        continue;
      }
      if (current) out.push(current);
      // A single word longer than the line is hard-split.
      let rest = word;
      while (rest.length > maxChars) {
        out.push(rest.slice(0, maxChars));
        rest = rest.slice(maxChars);
      }
      current = rest;
    }
    if (current) out.push(current);
  }
  return out;
}
