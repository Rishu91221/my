/**
 * Resolves the site's text (blueprint sections 2 and 13). Built-in text comes from the code; a CMS override replaces it
 * only when it keeps the same placeholders, so a page can never show a broken sentence. Pure: no React, no fetch.
 * Mirrors apps/api/src/cms/copy.rules.ts. Keep the two in step.
 */

export type CopyCatalogue = Record<string, string>;
export type CopyOverrides = Record<string, string>;
export type CopyVars = Record<string, string | number>;

const PLACEHOLDER = /\{([a-z][a-zA-Z0-9]{0,30})\}/g;
const has = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

export function placeholderNames(text: string): string[] {
  return (text.match(/\{[a-z][a-zA-Z0-9]{0,30}\}/g) ?? []).map((p) => p.slice(1, -1)).sort();
}

/** True when the override uses exactly the placeholders the built-in text uses. */
export function keepsPlaceholders(builtIn: string, override: string): boolean {
  const a = placeholderNames(builtIn);
  const b = placeholderNames(override);
  return a.length === b.length && a.every((p, i) => p === b[i]);
}

/** Fills {name} placeholders. A placeholder with no value stays visible, so a gap in the copy is easy to spot. */
export function fill(text: string, vars?: CopyVars): string {
  if (!vars) return text;
  return text.replace(PLACEHOLDER, (match, name: string) => (has(vars, name) ? String(vars[name]) : match));
}

export type Copy = {
  t: (key: string, vars?: CopyVars) => string;
  has: (key: string) => boolean;
};

/**
 * Build once per request with the site's overrides. A key with no built-in line returns the key itself and calls
 * onMissing, which makes a typo in the code visible instead of silent.
 */
export function createCopy(catalogue: CopyCatalogue, overrides: CopyOverrides = {}, onMissing?: (key: string) => void): Copy {
  return {
    t(key, vars) {
      if (!has(catalogue, key)) {
        onMissing?.(key);
        return key;
      }
      const builtIn = catalogue[key];
      const override = has(overrides, key) ? overrides[key] : undefined;
      const text = override !== undefined && keepsPlaceholders(builtIn, override) ? override : builtIn;
      return fill(text, vars);
    },
    has: (key) => has(catalogue, key),
  };
}

/** For the copy screen: overrides that point at no built-in line, and overrides that would break a placeholder. */
export function auditCopy(catalogue: CopyCatalogue, overrides: CopyOverrides) {
  const unknownKeys: string[] = [];
  const brokenPlaceholders: string[] = [];
  for (const [key, text] of Object.entries(overrides)) {
    if (!has(catalogue, key)) unknownKeys.push(key);
    else if (!keepsPlaceholders(catalogue[key], text)) brokenPlaceholders.push(key);
  }
  return { unknownKeys, brokenPlaceholders };
}
