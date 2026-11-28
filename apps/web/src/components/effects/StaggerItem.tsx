'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { DURATION_MS, motionDuration, staggerDelay, standardEasingCss } from '@/lib/motion';
import { useReducedMotion } from '@/lib/use-reduced-motion';

/**
 * Fades and lifts a list item in after a short delay based on its position.
 * The content is visible in the server HTML and without JavaScript. The animation runs only
 * after mount, and it is skipped entirely when the visitor has asked for reduced motion.
 */
export function StaggerItem({
  index,
  children,
  className,
}: {
  index: number;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || typeof el.animate !== 'function') return;
    const animation = el.animate(
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      {
        duration: motionDuration(DURATION_MS.slow, reduced),
        delay: staggerDelay(index),
        easing: standardEasingCss(),
        fill: 'backwards',
      },
    );
    return () => animation.cancel();
  }, [index, reduced]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
