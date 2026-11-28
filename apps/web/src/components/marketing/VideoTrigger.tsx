'use client';

import { useState } from 'react';
import { Play } from 'lucide-react';
import { VideoModal } from './VideoModal';

interface Props {
  videoUrl: string;
  title: string;
  subtitle?: string;
}

function toEmbedUrl(url: string): string {
  if (url.includes('/embed/')) return url;
  if (url.includes('youtu.be/')) return url.replace('youtu.be/', 'www.youtube.com/embed/');
  return url.replace('watch?v=', 'embed/');
}

export function VideoTrigger({ videoUrl, title, subtitle }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full aspect-square rounded-3xl bg-surface border border-subtle p-8 flex flex-col items-center justify-center relative overflow-hidden group shadow-lg"
      >
        <div className="absolute inset-0 bg-brand-gradient opacity-0 group-hover:opacity-10 transition-opacity duration-500" />
        
        {/* Play Icon is now hardcoded inside the Client Component */}
        <div className="h-20 w-20 rounded-full bg-brand/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform relative z-10">
          <Play className="h-8 w-8 text-brand ml-1" />
        </div>

        <div className="text-xl font-bold text-center relative z-10">{title}</div>
        {subtitle && (
          <div className="text-sm text-secondary mt-2 text-center relative z-10">{subtitle}</div>
        )}
      </button>
      {open && <VideoModal src={toEmbedUrl(videoUrl)} onClose={() => setOpen(false)} />}
    </>
  );
}
