'use client';

import { useState } from 'react';
import { Star, Video } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { VideoModal } from './VideoModal';
import { Testimonial } from '@/content/types';

function toEmbedUrl(url: string): string {
  if (url.includes('/embed/')) return url;
  if (url.includes('youtu.be/')) return url.replace('youtu.be/', 'www.youtube.com/embed/');
  return url.replace('watch?v=', 'embed/');
}

export function TestimonialCard({ testimonial: t }: { testimonial: Testimonial }) {
  const [open, setOpen] = useState(false);
  const stars = Math.min(5, Math.max(0, t.rating));

  return (
    <>
      <Card className="p-8 bg-surface flex flex-col justify-between relative overflow-hidden group">
        <div>
          <div className="flex items-center justify-between mb-6">
            <div className="flex gap-1" role="img" aria-label={`${stars} out of 5 stars`}>
              {Array.from({ length: stars }).map((_, i) => (
                <Star key={i} className="h-4 w-4 text-brand fill-brand" />
              ))}
            </div>
            {t.hasVideo && t.videoUrl && (
              <button
                onClick={() => setOpen(true)}
                className="flex items-center gap-1 text-xs font-bold text-brand bg-brand/10 px-2 py-1 rounded hover:bg-brand/20 transition-colors"
                aria-label={`Watch video testimonial from ${t.author}`}
              >
                <Video className="h-3 w-3" /> Watch
              </button>
            )}
          </div>
          <p className="text-lg font-medium leading-relaxed mb-6">&ldquo;{t.quote}&rdquo;</p>
        </div>
        <div>
          <div className="font-bold">{t.author}</div>
          <div className="text-sm text-secondary">{t.role}</div>
        </div>
      </Card>
      {open && t.videoUrl && (
        <VideoModal src={toEmbedUrl(t.videoUrl)} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
