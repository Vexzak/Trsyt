import { useCallback, useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { cn } from '../lib/utils';
import type { DateRow, FavoriteRow, LocationRow, MediaRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { LocationCard } from '../components/map/LocationCard';
import { DateCard } from '../components/dates/DateCard';

interface LocWithMedia extends LocationRow {
  media: MediaRow[];
}

export default function FavoritesPage() {
  const { coupleId, user } = useAuth();
  const [tab, setTab] = useState<'places' | 'dates'>('places');
  const [favoriteLocations, setFavoriteLocations] = useState<LocWithMedia[]>([]);
  const [favoriteDates, setFavoriteDates] = useState<Array<DateRow & { location: { id: string; name: string } | null; media: MediaRow[] }>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!coupleId || !user) return;
    const { data: favs } = await supabase.from('favorites').select('*').eq('user_id', user.id);
    const rows = (favs as FavoriteRow[] | null) ?? [];
    const locationIds = rows.map((f) => f.location_id).filter(Boolean) as string[];
    const dateIds = rows.map((f) => f.date_id).filter(Boolean) as string[];

    const [locsRes, datesRes] = await Promise.all([
      locationIds.length
        ? supabase.from('locations').select('*, media(*)').in('id', locationIds)
        : Promise.resolve({ data: [] as LocWithMedia[] }),
      dateIds.length
        ? supabase.from('dates').select('*, location:locations!location_id(id, name), media(*)').in('id', dateIds)
        : Promise.resolve({ data: [] as Array<DateRow & { location: { id: string; name: string } | null; media: MediaRow[] }> })
    ]);

    setFavoriteLocations((locsRes.data as LocWithMedia[] | null) ?? []);
    setFavoriteDates((datesRes.data as Array<DateRow & { location: { id: string; name: string } | null; media: MediaRow[] }> | null) ?? []);
    setLoading(false);
  }, [coupleId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('favorites', coupleId, load);

  const unfavoriteLocation = async (id: string) => {
    if (!user) return;
    await supabase.from('favorites').delete().eq('user_id', user.id).eq('location_id', id);
    void load();
  };

  const unfavoriteDate = async (id: string) => {
    if (!user) return;
    await supabase.from('favorites').delete().eq('user_id', user.id).eq('date_id', id);
    void load();
  };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Favorites" subtitle="The ones closest to our hearts" backTo="/" />

      <div className="mb-5 inline-flex rounded-full border border-beige bg-white/80 p-1 shadow-card">
        {(['places', 'dates'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full px-5 py-2 text-sm font-medium capitalize transition',
              tab === t ? 'bg-rose-500 text-white' : 'text-charcoal-light hover:bg-cream'
            )}
          >
            {t} {t === 'places' ? `(${favoriteLocations.length})` : `(${favoriteDates.length})`}
          </button>
        ))}
      </div>

      {loading ? (
        <PageSkeleton label="Finding your favorites…" />
      ) : tab === 'places' ? (
        favoriteLocations.length === 0 ? (
          <EmptyState icon={Heart} title="No favorite places yet" description="Tap the heart on any place or dream destination to keep it here." />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {favoriteLocations.map((loc) => (
              <LocationCard
                key={loc.id}
                location={loc}
                media={[...(loc.media ?? [])].sort((a, b) => a.sort_order - b.sort_order)}
                favorite
                onToggleFavorite={() => void unfavoriteLocation(loc.id)}
              />
            ))}
          </div>
        )
      ) : favoriteDates.length === 0 ? (
        <EmptyState icon={Heart} title="No favorite dates yet" description="Tap the heart on a date to keep it close." />
      ) : (
        <div className="space-y-3">
          {favoriteDates.map((d) => (
            <DateCard
              key={d.id}
              date={d}
              locationName={d.location?.name}
              media={[...(d.media ?? [])].sort((a, b) => a.sort_order - b.sort_order)}
              favorite
              onToggleFavorite={() => void unfavoriteDate(d.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
