import { cn } from '@/lib/utils';

/**
 * The Nova Horizon mark: a rounded gradient tile with a stroked "N" and a horizon dot.
 * Decorative when shown next to the wordmark (the link text already names the company),
 * so the glyph is hidden from assistive technology by default.
 * No hooks: safe to render from server components.
 */
export function BrandMark({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-10 w-10 rounded-xl' : size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-8 w-8 rounded-lg';
  return (
    <span className={cn('grid shrink-0 place-items-center bg-brand-gradient shadow-md shadow-brand/25', box, className)}>
      <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className="h-[62%] w-[62%]">
        <path
          d="M9 23V9l14 14V9"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24.5" cy="7.5" r="1.9" fill="#ffffff" />
      </svg>
    </span>
  );
}
