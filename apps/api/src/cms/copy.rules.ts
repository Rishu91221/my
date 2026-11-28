/**
 * Copy overrides: every line of text on the public site can be replaced from the CMS (blueprint sections 2 and 13).
 * Pure rules: no I/O, no framework imports.
 *
 * A line is addressed by a key such as "home.hero.title". Its value is plain text only: no markup, no links, no
 * scripts. An empty value means "use the built-in text", so clearing a field resets it. Placeholders such as {count}
 * belong to the code; a replacement must keep the same placeholders as the built-in text. The web app checks that and
 * falls back to the built-in text when they differ, so a page can never show a broken sentence.
 */

export const COPY_VERSION = 1;
export const MAX_COPY_KEYS = 2000;
export const MAX_COPY_VALUE = 1000;
export const COPY_KEY = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+){0,7}$/;

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const PLACEHOLDER = /\{[a-z][a-zA-Z0-9]{0,30}\}/g;

export type CopyOverrides = Record<string, string>;
export type CopyResult = { ok: true; value: CopyOverrides } | { ok: false; problems: string[] };

/** The placeholder names in a line, sorted, such as ["count", "name"]. */
export function placeholderNames(text: string): string[] {
  return (text.match(PLACEHOLDER) ?? []).map((p) => p.slice(1, -1)).sort();
}

export function validateCopy(input: unknown): CopyResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, problems: ['Copy overrides must be an object of key and text pairs'] };
  }
  const entries = Object.entries(input as Record<string, unknown>);
  const problems: string[] = [];
  if (entries.length > MAX_COPY_KEYS) problems.push(`At most ${MAX_COPY_KEYS} copy lines can be overridden`);

  const value: CopyOverrides = {};
  for (const [key, raw] of entries) {
    if (!COPY_KEY.test(key)) {
      problems.push(`Copy key "${key.slice(0, 60)}" must look like home.hero.title`);
      continue;
    }
    if (typeof raw !== 'string') {
      problems.push(`${key} must be text`);
      continue;
    }
    const text = raw.trim();
    if (text === '') continue; // empty means "use the built-in text"
    if (text.length > MAX_COPY_VALUE) {
      problems.push(`${key} is longer than ${MAX_COPY_VALUE} characters`);
      continue;
    }
    if (CONTROL.test(text)) {
      problems.push(`${key} contains a control character`);
      continue;
    }
    if (/[<>]/.test(text)) {
      problems.push(`${key} is plain text: remove the < and > characters`);
      continue;
    }
    if (/[{}]/.test(text.replace(PLACEHOLDER, ''))) {
      problems.push(`${key} has a brace that is not a placeholder; placeholders look like {name}`);
      continue;
    }
    value[key] = text;
  }
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value };
}
