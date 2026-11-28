'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { DURATION_MS, STAGGER, staggerDelay } from '@/lib/motion';

/**
 * Reveals its children as they scroll into view, built on the Motion library (blueprint section 28). Durations and the
 * stagger come from lib/motion.ts so every reveal on the site moves the same way. With reduced motion turned on, content
 * appears at once with no movement (blueprint section 25).
 */
export function MotionReveal({ children, index = 0, className }: { children: ReactNode; index?: number; className?: string }) {
  const reduce = useReducedMotion();
  const delayMs = reduce ? 0 : Math.min(staggerDelay(index), STAGGER.max);
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: DURATION_MS.slow / 1000, ease: [0.22, 1, 0.36, 1], delay: delayMs / 1000 }}
    >
      {children}
    </motion.div>
  );
}
