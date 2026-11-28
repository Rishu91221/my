import { COPY_CATALOGUE } from '@/content/copy.catalogue';
import { LOCALE_CATALOGUES } from '@/content/copy.locales';

/** The built-in text for one interface language. English is the base; other languages override only what they translate. */
export function resolveCatalogue(locale: string): Record<string, string> {
  const extra = locale === 'en' ? {} : (LOCALE_CATALOGUES as Record<string, Record<string, string>>)[locale] ?? {};
  return { ...COPY_CATALOGUE, ...extra };
}
