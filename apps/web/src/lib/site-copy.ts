/**
 * Site text for server components (blueprint sections 2 and 13). Reads the visitor's language from the cookie, the site's
 * copy overrides from the public API (English only, because overrides edit the English text), and resolves each line.
 * Client components use CopyProvider and useCopy instead.
 */
import { cookies } from 'next/headers';
import { DEFAULT_LOCALE } from './cms-document';
import { readPublicSite } from './cms-public';
import { createCopy, type Copy } from './copy';
import { resolveCatalogue } from './i18n';
import { LOCALE_COOKIE, parseLocale } from './locale';

export async function serverCopy(): Promise<Copy> {
  const jar = await cookies();
  const locale = parseLocale(jar.get(LOCALE_COOKIE)?.value);
  const site = (await readPublicSite(DEFAULT_LOCALE))?.document;
  return createCopy(resolveCatalogue(locale), locale === 'en' ? site?.copy ?? {} : {});
}
