/**
 * Interface languages (blueprint section 2: multilingual support). The visitor's choice is stored in a cookie, so the
 * server renders the right language on the first request. Pure: no framework imports, so client and server share it.
 */
export const LOCALE_COOKIE = 'nh_lang';
export const UI_LOCALES = ['en', 'es', 'fr', 'de'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];
export const LOCALE_LABELS: Record<UiLocale, string> = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch' };

export function parseLocale(raw: string | null | undefined): UiLocale {
  return (UI_LOCALES as readonly string[]).includes(raw ?? '') ? (raw as UiLocale) : 'en';
}
