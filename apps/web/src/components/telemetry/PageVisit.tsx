'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { parseUtm } from '@/lib/utm';

/**
 * Reports one visit per route change to the landing-page tracker (blueprint section 15). Sends only the path and
 * the utm_source and utm_campaign from the current URL. No cookies, no identifiers, no query string, and nothing
 * about the visitor. Admin and client portal pages are never reported.
 *
 * Fire-and-forget: keepalive lets the request finish during navigation, and every failure is ignored, so a visit
 * that does not record never affects the page.
 */

const ENDPOINT = '/api/v1/public/visits';
const PRIVATE_PREFIXES = ['/admin', '/portal'];

export function PageVisit() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    try {
      if (!pathname || typeof window === 'undefined') return;
      if (PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
      if (lastSent.current === pathname) return;
      lastSent.current = pathname;

      const utm = parseUtm(window.location.search);
      const body = JSON.stringify({
        path: pathname,
        utmSource: utm.utm_source ?? null,
        utmCampaign: utm.utm_campaign ?? null,
      });

      void fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
        credentials: 'omit',
      }).catch(() => {
        // Network or server failure: the visit is not recorded, and the page is unaffected.
      });
    } catch {
      // Unexpected failure in the tracker must never reach the page.
    }
  }, [pathname]);

  return null;
}
