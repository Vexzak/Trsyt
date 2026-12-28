import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2, ImageOff } from 'lucide-react';
import type { MediaRow } from '../../types';
import { StorageImage } from './StorageImage';
import { cn } from '../../lib/utils';

export function PhotoCarousel({
  media,
  alt,
  canEdit = false,
  onReorder,
  onDelete
}: {
  media: MediaRow[];
  alt: string;
  canEdit?: boolean;
  onReorder?: (ordered: MediaRow[]) => void;
  onDelete?: (item: MediaRow) => void;
}) {
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const items = media;
  const count = items.length;

  useEffect(() => {
    if (index > count - 1) setIndex(Math.max(0, count - 1));
  }, [count, index]);

  const scrollToIndex = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(count - 1, next));
    setIndex(clamped);
    const el = trackRef.current;
    if (el) {
      el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    }
  }, [count]);

  const onScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (next !== index && next >= 0 && next < count) setIndex(next);
  };

  if (count === 0) {
    return (
      <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-sand bg-beige/40 text-charcoal-muted">
        <ImageOff className="h-7 w-7 opacity-50" />
        <p className="text-sm">No photos yet</p>
      </div>
    );
  }

  const current = items[Math.min(index, count - 1)];

  const move = (dir: -1 | 1) => {
    if (!onReorder) return;
    const target = index + dir;
    if (target < 0 || target >= count) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onReorder(next);
    setIndex(target);
  };

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-3xl bg-beige shadow-card">
        <div
          ref={trackRef}
          className="flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={onScroll}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(dx) > 45) scrollToIndex(index + (dx < 0 ? 1 : -1));
          }}
        >
          {items.map((item, i) => (
            <div key={item.id} className="h-full w-full shrink-0 snap-center">
              <StorageImage path={item.storage_path} alt={`${alt} photo ${i + 1}`} className="h-full w-full" />
            </div>
          ))}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => scrollToIndex(index - 1)}
              disabled={index === 0}
              className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-charcoal shadow-card backdrop-blur transition disabled:opacity-0"
              aria-label="Previous photo"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToIndex(index + 1)}
              disabled={index === count - 1}
              className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-charcoal shadow-card backdrop-blur transition disabled:opacity-0"
              aria-label="Next photo"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-charcoal/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              {index + 1} / {count}
            </span>
          </>
        )}

        {canEdit && onDelete && current && (
          <button
            type="button"
            onClick={() => onDelete(current)}
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/85 text-rose-600 shadow-card backdrop-blur transition hover:bg-white"
            aria-label="Delete this photo"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToIndex(i)}
              aria-label={`Go to photo ${i + 1}`}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index ? 'w-5 bg-rose-400' : 'w-1.5 bg-sand hover:bg-rose-200'
              )}
            />
          ))}
        </div>
        {canEdit && onReorder && count > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => move(-1)}
              disabled={index === 0}
              className="flex h-8 items-center gap-1 rounded-full border border-beige bg-white/80 px-2.5 text-xs text-charcoal-light transition hover:bg-white disabled:opacity-40"
              aria-label="Move photo earlier"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Earlier
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              disabled={index === count - 1}
              className="flex h-8 items-center gap-1 rounded-full border border-beige bg-white/80 px-2.5 text-xs text-charcoal-light transition hover:bg-white disabled:opacity-40"
              aria-label="Move photo later"
            >
              Later <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
