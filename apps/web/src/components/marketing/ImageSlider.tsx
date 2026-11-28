'use client';

import { useState, useEffect } from 'react';

export function ImageSlider({ images }: { images: string[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!images || images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % images.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [images]);

  if (!images || images.length === 0) return null;

  return (
    // We use the padding-bottom 56.25% trick (which is 9/16) to force a perfect 16:9 aspect ratio container.
    // It scales perfectly on mobile, tablet, and desktop.
    <div 
      style={{ 
        position: 'relative', 
        width: '100%', 
        paddingBottom: '56.25%', // 16:9 Aspect Ratio
        overflow: 'hidden', 
        borderRadius: '1.5rem', 
        backgroundColor: '#1E293B',
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)'
      }}
    >
      {images.map((img, index) => (
        <div
          key={index}
          // The wrapper fills the absolute boundaries of the 16:9 box
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            opacity: index === currentIndex ? 1 : 0,
            zIndex: index === currentIndex ? 10 : 0,
            transition: 'opacity 1000ms ease-in-out',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src={img} 
            alt={`Slide ${index + 1}`} 
            // objectFit cover ensures the image fills the 16:9 box without stretching
            style={{ 
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%', 
              height: '100%', 
              objectFit: 'cover',
              display: 'block'
            }}
            loading={index === 0 ? "eager" : "lazy"}
          />
        </div>
      ))}
      
      {/* Navigation Dots */}
      <div style={{ position: 'absolute', bottom: '1.5rem', left: 0, right: 0, zIndex: 20, display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
        {images.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrentIndex(i)}
            aria-label={`Go to slide ${i + 1}`}
            style={{
              height: '10px',
              width: i === currentIndex ? '32px' : '10px',
              borderRadius: '9999px',
              backgroundColor: i === currentIndex ? '#3B82F6' : 'rgba(255, 255, 255, 0.5)',
              transition: 'all 300ms',
              border: 'none',
              cursor: 'pointer'
            }}
          />
        ))}
      </div>
    </div>
  );
}
