/** Content locales (blueprint section 13). Pure rules: which locales exist and how translations are keyed. */

export const SUPPORTED_LOCALES = ['en', 'es', 'fr', 'de'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** Accepts 'fr', 'fr-CA' or 'fr_CA'. Anything unsupported or missing falls back to the default locale. */
export function normalizeLocale(input: string | undefined | null): Locale {
  if (!input) return DEFAULT_LOCALE;
  const base = input.trim().toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(base) ? (base as Locale) : DEFAULT_LOCALE;
}

/** Translations are stored as their own rows: 'homepage@fr'. The default language keeps the bare key. */
export function localizedKey(key: string, locale: Locale): string {
  return locale === DEFAULT_LOCALE ? key : `${key}@${locale}`;
}
