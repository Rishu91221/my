'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, LOCALE_LABELS, UI_LOCALES, parseLocale, type UiLocale } from '@/lib/locale';

/** Chooses the interface language. The choice is stored in a cookie, and the page is refreshed in the new language. */
export function LanguageSwitcher() {
  const router = useRouter();
  const [value, setValue] = useState<UiLocale>('en');

  useEffect(() => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
    setValue(parseLocale(match ? decodeURIComponent(match[1]) : null));
  }, []);

  return (
    <label className="flex items-center gap-2 text-sm text-secondary">
      <span className="sr-only">Language</span>
      <select
        value={value}
        onChange={(e) => {
          const next = parseLocale(e.target.value);
          document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
          setValue(next);
          router.refresh();
        }}
        className="rounded-lg border border-subtle bg-surface px-2 py-1 text-primary"
      >
        {UI_LOCALES.map((l) => (
          <option key={l} value={l}>{LOCALE_LABELS[l]}</option>
        ))}
      </select>
    </label>
  );
}
