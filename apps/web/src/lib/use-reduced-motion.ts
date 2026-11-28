'use client';

import { useEffect, useState } from 'react';
import { REDUCED_MOTION_QUERY } from './motion';

/**
 * Tracks the operating-system "reduce motion" setting and updates when it changes.
 * Returns false during server rendering and on the first client render, so markup matches.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return reduced;
}
