'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createCopy, type Copy } from './copy';
import { resolveCatalogue } from './i18n';

const CopyContext = createContext<Copy>(createCopy(resolveCatalogue('en'), {}));

/**
 * Gives client components the visitor's language and the site's copy overrides. The layout (a server component) reads both
 * once and passes them here, so every client component resolves text the same way the server does.
 */
export function CopyProvider({ locale, overrides, children }: { locale: string; overrides: Record<string, string>; children: ReactNode }) {
  const copy = useMemo(() => createCopy(resolveCatalogue(locale), locale === 'en' ? overrides : {}), [locale, overrides]);
  return <CopyContext.Provider value={copy}>{children}</CopyContext.Provider>;
}

export function useCopy(): Copy {
  return useContext(CopyContext);
}
