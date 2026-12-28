import { useEffect, useState } from 'react';
import type { MediaRow } from '../../types';
import { cn } from '../../lib/utils';
import { useSignedUrl } from '../../hooks/useSignedUrl';

function Slide({ path, alt, active }: { path: string; alt: string; active: boolean }) {
  const { url, loading } = useSignedUrl(path);
  return (
    <img
      src={url ?? undefined}
      alt={alt}
      loading="lazy"
      draggable={false}
      aria-hidden={!active}
      className={cn(
        'absolute inset-0 h-full w-full object-cover transition-opacity duration-500',
        active && !loading && url ? 'opacity-100' : 'opacity-0'
      )}
    />
  );
}

export function PhotoSlideshow({ media, alt, className }: { media: MediaRow[]; alt: string; className?: string }) {
  const photos = [...media].sort((a, b) => a.sort_order - b.sort_order);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    if (photos.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % photos.length);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [media, photos.length]);

  return (
    <div className={cn('relative isolate overflow-hidden bg-beige/70', className)} aria-label={`${photos.length} photos of ${alt}`}>
      {photos.map((photo, index) => (
        <Slide key={photo.id} path={photo.storage_path} alt={alt} active={index === activeIndex} />
      ))}
      {photos.length > 1 && (
        <span className="absolute bottom-2 right-2 z-10 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] text-paper">
          {activeIndex + 1} / {photos.length}
        </span>
      )}
    </div>
  );
}
