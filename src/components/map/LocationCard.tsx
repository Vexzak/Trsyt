import { Link } from 'react-router-dom';
import { Heart, MapPin, CalendarDays, Sparkles } from 'lucide-react';
import type { DateRow, LocationRow, MediaRow } from '../../types';
import { CATEGORY_META, cn, formatDate, normalizeLocationCategory } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { StorageImage } from '../media/StorageImage';

export function LocationCard({
  location,
  media,
  nextDate,
  favorite,
  onToggleFavorite
}: {
  location: LocationRow;
  media: MediaRow[];
  nextDate?: DateRow | null;
  favorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const displayCategory = nextDate ? 'upcoming' : normalizeLocationCategory(location.category);
  const meta = CATEGORY_META[displayCategory];
  const cover = media[0];

  return (
    <div className="group relative overflow-hidden rounded-3xl border border-beige/80 bg-white/85 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link to={`/map/${location.id}`} className="block">
        <div className="relative">
          <StorageImage path={cover?.storage_path} alt={location.name} className="aspect-[16/10] w-full" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
          <Badge className={cn('absolute left-3 top-3 bg-white/90 shadow-card', meta.badge)}>
            {location.category === 'dream' && <Sparkles className="h-3 w-3" />}
            {meta.label}
          </Badge>
        </div>
        <div className="p-4">
          <h3 className="truncate font-serif text-xl font-semibold text-charcoal">{location.name}</h3>
          {location.address && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-charcoal-muted">
              <MapPin className="h-3.5 w-3.5 shrink-0" /> {location.address}
            </p>
          )}
          <div className="mt-2.5 flex items-center gap-2 text-xs text-charcoal-light">
            {nextDate ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
                <CalendarDays className="h-3 w-3" /> {formatDate(nextDate.starts_at, 'MMM d, yyyy')}
              </span>
            ) : location.target_date ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">
                <CalendarDays className="h-3 w-3" /> Target {formatDate(location.target_date, 'MMM yyyy')}
              </span>
            ) : location.country ? (
              <span className="rounded-full bg-beige px-2.5 py-1">{location.country}</span>
            ) : null}
            {location.estimated_budget != null && location.category === 'dream' && (
              <span className="rounded-full bg-beige px-2.5 py-1">Budget {Number(location.estimated_budget).toLocaleString()}</span>
            )}
          </div>
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onToggleFavorite();
          }}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-rose-500 shadow-card backdrop-blur transition hover:bg-white"
          aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart className={cn('h-4 w-4', favorite && 'fill-rose-500')} />
        </button>
      )}
    </div>
  );
}

export function LocationListItem({
  location,
  media,
  nextDate,
  favorite,
  onToggleFavorite
}: {
  location: LocationRow;
  media: MediaRow[];
  nextDate?: DateRow | null;
  favorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const displayCategory = nextDate ? 'upcoming' : normalizeLocationCategory(location.category);
  const meta = CATEGORY_META[displayCategory];
  const cover = media[0];

  return (
    <div className="flex items-center gap-3 rounded-3xl border border-beige/80 bg-white/85 p-3 shadow-card">
      <Link to={`/map/${location.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <StorageImage path={cover?.storage_path} alt={location.name} className="h-20 w-20 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: meta.pin }} />
            <h3 className="truncate font-serif text-lg font-semibold text-charcoal">{location.name}</h3>
          </div>
          <p className="mt-0.5 truncate text-xs text-charcoal-muted">{location.address || meta.label}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge className={meta.badge}>{meta.label}</Badge>
            {nextDate && (
              <span className="text-[11px] text-charcoal-light">{formatDate(nextDate.starts_at, 'MMM d, yyyy')}</span>
            )}
          </div>
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          type="button"
          onClick={onToggleFavorite}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-rose-500 transition hover:bg-rose-50"
          aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart className={cn('h-4 w-4', favorite && 'fill-rose-500')} />
        </button>
      )}
    </div>
  );
}
