'use client';

import { useEffect } from 'react';
import { parseUtm, pickFirstVisit, readStored, UTM_STORAGE_KEY } from '@/lib/utm';

/** Records the campaign a visitor arrived from, once. Renders nothing. */
export function UtmCapture() {
  useEffect(() => {
    try {
      const stored = readStored(window.localStorage.getItem(UTM_STORAGE_KEY));
      const next = pickFirstVisit(stored, parseUtm(window.location.search));
      if (next && next !== stored) {
        window.localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Storage is blocked (private mode or disabled cookies). Capture is skipped quietly.
    }
  }, []);
  return null;
}
