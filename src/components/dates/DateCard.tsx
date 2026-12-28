import { Link } from 'react-router-dom';
import { CalendarDays, Heart, MapPin } from 'lucide-react';
import type { DateRow, MediaRow } from '../../types';
import { DATE_STATUS_META, cn, formatDateTime } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { StorageImage } from '../media/StorageImage';
import { useCountdown } from '../../hooks/useCountdown';

export function DateCard({
  date,
  locationName,
  media,
  favorite,
  onToggleFavorite,
  showCountdown = true
}: {
  date: DateRow;
  locationName?: string | null;
  media?: MediaRow[];
  favorite?: boolean;
  onToggleFavorite?: () => void;
  showCountdown?: boolean;
}) {
  const meta = DATE_STATUS_META[date.status];
  const cover = media?.[0];
  const active = date.status === 'planned' || date.status === 'upcoming';
  const countdown = useCountdown(showCountdown && active ? date.starts_at : null);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-beige/80 bg-white/85 shadow-card transition hover:shadow-lift">
      <Link to={`/calendar/${date.id}`} className="flex items-stretch gap-0">
        {cover && <StorageImage path={cover.storage_path} alt={date.title} className="hidden w-28 shrink-0 sm:block" />}
        <div className="min-w-0 flex-1 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Badge className={meta.badge}>{meta.label}</Badge>
              <h3 className="mt-1.5 truncate font-serif text-xl font-semibold text-charcoal">{date.title}</h3>
            </div>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onToggleFavorite();
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-rose-500 transition hover:bg-rose-50"
                aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Heart className={cn('h-4 w-4', favorite && 'fill-rose-500')} />
              </button>
            )}
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-charcoal-light">
            <CalendarDays className="h-4 w-4 text-rose-400" /> {formatDateTime(date.starts_at)}
          </p>
          {locationName && (
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-charcoal-muted">
              <MapPin className="h-3.5 w-3.5 shrink-0" /> {locationName}
            </p>
          )}
          {countdown && !countdown.isPast && (
            <p className="mt-2 inline-flex rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
              {countdown.isToday
                ? "It's today! ❤️"
                : `${countdown.days > 0 ? `${countdown.days}d ` : ''}${countdown.hours}h ${countdown.minutes}m — ${countdown.label}`}
            </p>
          )}
        </div>
      </Link>
    </div>
  );
}
