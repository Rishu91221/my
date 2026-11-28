'use client';

import { useState } from 'react';
import { X, ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';

export function AnnouncementBar({ text, isActive }: { text: string; isActive: boolean }) {
  const [isVisible, setIsVisible] = useState(true);

  if (!isActive || !isVisible || !text) return null;

  return (
    <div className="relative z-[60] bg-brand-gradient px-10 py-2.5 text-center text-sm font-medium text-white">
      <div className="flex items-center justify-center gap-2">
        <Sparkles className="hidden h-3.5 w-3.5 opacity-90 sm:block" aria-hidden />
        <span>{text}</span>
        <Link
          href="/contact"
          className="hidden items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold transition-colors hover:bg-white/25 sm:inline-flex"
        >
          Let&apos;s talk <ArrowRight className="h-3 w-3" aria-hidden />
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setIsVisible(false)}
        className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full transition-colors hover:bg-white/15"
        aria-label="Close announcement"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
