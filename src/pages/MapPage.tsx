import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, List, Map as MapIcon, MapPin, Plus, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { coordinatesFromGoogleMapsLink, searchPlaces, type GeocodeResult } from '../lib/geocoding';
import { CATEGORY_META, cn, normalizeLocationCategory } from '../lib/utils';
import type { DateRow, FavoriteRow, LocationCategory, LocationRow, MediaRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { MapView } from '../components/map/MapView';
import { LocationCard, LocationListItem } from '../components/map/LocationCard';
import { LocationForm } from '../components/map/LocationForm';
import { DateForm } from '../components/dates/DateForm';
import { useToast } from '../contexts/ToastContext';

const FILTERS: Array<{ value: 'all' | LocationCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'saved', label: 'Bucket list' },
  { value: 'dream', label: 'Dreams' }
];

async function resolveGoogleMapsCoordinates(link: string): Promise<{ latitude: number; longitude: number }> {
  const direct = coordinatesFromGoogleMapsLink(link);
  if (direct) return direct;

  const { data, error } = await supabase.functions.invoke<{ latitude: number; longitude: number }>(
    'resolve-google-maps-link',
    { body: { link: link.trim() } }
  );
  if (!error && data) return data;

  const status = (error as { context?: { status?: number } } | null)?.context?.status;
  if (status === 404) throw new Error('Google short-link support is not deployed yet.');
  throw new Error('Could not read coordinates from this link. Try a full Google Maps URL or paste coordinates as latitude, longitude.');
}

export default function MapPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { coupleId, user, profile } = useAuth();
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [mediaByLocation, setMediaByLocation] = useState<Record<string, MediaRow[]>>({});
  const [nextDates, setNextDates] = useState<Record<string, DateRow>>({});
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'map' | 'list'>('map');
  const [filter, setFilter] = useState<'all' | LocationCategory>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!coupleId || !user) return;
    const [locRes, mediaRes, datesRes, dateLocationsRes, favRes] = await Promise.all([
      supabase.from('locations').select('*').eq('couple_id', coupleId).order('updated_at', { ascending: false }),
      supabase.from('media').select('*').eq('couple_id', coupleId).order('sort_order', { ascending: true }),
      supabase
        .from('dates')
        .select('*')
        .eq('couple_id', coupleId)
        .in('status', ['planned', 'upcoming'])
        .gte('starts_at', new Date().toISOString())
        .order('starts_at', { ascending: true }),
      supabase.from('dates').select('id, location_id').eq('couple_id', coupleId).not('location_id', 'is', null),
      supabase.from('favorites').select('*').eq('couple_id', coupleId).eq('user_id', user.id)
    ]);

    setLocations((locRes.data as LocationRow[] | null) ?? []);

    const mediaMap: Record<string, MediaRow[]> = {};
    const attachedMediaIds: Record<string, Set<string>> = {};
    const attachMedia = (locationId: string, media: MediaRow) => {
      const ids = (attachedMediaIds[locationId] ||= new Set<string>());
      if (ids.has(media.id)) return;
      ids.add(media.id);
      (mediaMap[locationId] ||= []).push(media);
    };

    for (const m of (mediaRes.data as MediaRow[] | null) ?? []) {
      if (m.location_id) attachMedia(m.location_id, m);
    }

    const locationByDateId = new Map<string, string>();
    for (const date of (dateLocationsRes.data as Array<{ id: string; location_id: string | null }> | null) ?? []) {
      if (date.location_id) locationByDateId.set(date.id, date.location_id);
    }
    for (const m of (mediaRes.data as MediaRow[] | null) ?? []) {
      if (!m.date_id) continue;
      const locationId = locationByDateId.get(m.date_id);
      if (locationId) attachMedia(locationId, m);
    }
    setMediaByLocation(mediaMap);

    const nextMap: Record<string, DateRow> = {};
    for (const d of (datesRes.data as DateRow[] | null) ?? []) {
      if (d.location_id && !nextMap[d.location_id]) nextMap[d.location_id] = d;
    }
    setNextDates(nextMap);

    setFavIds(new Set(((favRes.data as FavoriteRow[] | null) ?? []).map((f) => f.location_id).filter(Boolean) as string[]));
    setLoading(false);
  }, [coupleId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('locations', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('dates', coupleId, load);
  useRealtime('favorites', coupleId, load);

  const displayLocations = useMemo(
    () =>
      locations.map((location) => ({
        ...location,
        category: nextDates[location.id] ? 'upcoming' as const : normalizeLocationCategory(location.category)
      })),
    [locations, nextDates]
  );

  const visible = useMemo(
    () => (filter === 'all' ? displayLocations : displayLocations.filter((location) => location.category === filter)),
    [displayLocations, filter]
  );

  const toggleFavorite = async (location: LocationRow) => {
    if (!coupleId || !user) return;
    if (favIds.has(location.id)) {
      const { error } = await supabase
        .from('favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('location_id', location.id);
      if (error) toast(error.message, 'error');
    } else {
      const { error } = await supabase.from('favorites').insert({
        couple_id: coupleId,
        user_id: user.id,
        location_id: location.id
      });
      if (error) toast(error.message, 'error');
    }
    void load();
  };

  const runSearch = async () => {
    if (query.trim().length < 2) return;
    const searchTerm = query.trim();
    const isGoogleMapsInput = /^https?:\/\//i.test(searchTerm) || Boolean(coordinatesFromGoogleMapsLink(searchTerm));
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setSearchError(null);
    try {
      if (isGoogleMapsInput) {
        const coords = await resolveGoogleMapsCoordinates(searchTerm);
        setView('map');
        setFocusCoords({ lat: coords.latitude, lng: coords.longitude });
        setQuery('');
        setResults([]);
        return;
      }
      const found = await searchPlaces(query, controller.signal);
      setResults(found);
      if (found.length === 0) setSearchError('No places found. Try Google Maps or a more specific search.');
      else {
        setView('map');
        setFocusCoords({ lat: found[0].latitude, lng: found[0].longitude });
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const focusResult = (r: GeocodeResult) => {
    setView('map');
    setFocusCoords({ lat: r.latitude, lng: r.longitude });
    setResults([]);
    setQuery('');
  };

  const openAdd = () => {
    setAddOpen(true);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Our Map"
        subtitle="Places we've been, places we'll go"
        right={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDateOpen(true)} className="h-10" aria-label="Plan a date">
              <CalendarPlus className="h-4 w-4" /> <span className="hidden sm:inline">Plan date</span>
            </Button>
            <Button size="sm" onClick={openAdd} className="h-10" aria-label="Add place">
              <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Add place</span>
            </Button>
          </div>
        }
      />

      {/* Search */}
      <div className="relative mb-3">
        <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runSearch();
          }}
          placeholder="Search a place or paste a Google Maps link…"
          className="w-full rounded-2xl border border-beige bg-white/85 min-h-12 py-3 pl-10 pr-40 text-base text-charcoal shadow-card placeholder:text-charcoal-muted/70 focus:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-200/70"
        />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
          <button
            type="button"
            onClick={() => void runSearch()}
            disabled={searching}
            className="min-h-9 rounded-full bg-rose-500 px-4 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-60"
          >
            {searching ? '...' : 'Search'}
          </button>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim() || 'General Santos City')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center rounded-full border border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
            aria-label="Search in Google Maps"
          >
            Gmaps
          </a>
        </div>
        {results.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-[600] mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-beige bg-white shadow-lift">
            {results.map((r, i) => (
              <li key={`${r.latitude}-${r.longitude}-${i}`}>
                <button
                  type="button"
                  onClick={() => focusResult(r)}
                  className="flex w-full items-start gap-2 border-b border-beige/60 px-3.5 py-2.5 text-left text-sm text-charcoal-light last:border-0 hover:bg-cream"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{r.displayName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        </div>
        {searchError && <p className="mt-1.5 text-xs text-rose-600">{searchError}</p>}

      </div>

      {/* Filters + view toggle */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 min-h-11 rounded-full px-4 text-sm font-medium transition',
                filter === f.value ? 'bg-charcoal text-ivory' : 'bg-white/80 text-charcoal-light hover:bg-beige'
              )}
            >
              {f.value !== 'all' && (
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_META[f.value].pin }} />
              )}
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 rounded-full border border-beige bg-white/80 p-1 shadow-card">
          <button
            type="button"
            onClick={() => setView('map')}
            className={cn('flex h-11 w-11 items-center justify-center rounded-full transition', view === 'map' && 'bg-rose-500 text-white')}
            aria-label="Map view"
          >
            <MapIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={cn('flex h-11 w-11 items-center justify-center rounded-full transition', view === 'list' && 'bg-rose-500 text-white')}
            aria-label="List view"
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <PageSkeleton label="Unfolding our map…" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={filter === 'all' ? 'No places pinned yet' : `No ${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} places`}
          description="Search for a place or drop a pin to start mapping your story together."
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add our first place
            </Button>
          }
        />
      ) : view === 'map' ? (
        <div className="space-y-3">
          <MapView
            locations={visible}
            focusCoords={focusCoords}
            onSelect={(id) => navigate(`/map/${id}`)}
            className="h-[52vh] min-h-[360px] w-full"
          />
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-charcoal-muted">
            {(Object.keys(CATEGORY_META) as LocationCategory[]).map((cat) => (
              <span key={cat} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CATEGORY_META[cat].pin }} />
                {CATEGORY_META[cat].label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visible.map((loc) => (
              <LocationListItem
                key={loc.id}
                location={loc}
                media={mediaByLocation[loc.id] ?? []}
                nextDate={nextDates[loc.id]}
                favorite={favIds.has(loc.id)}
                onToggleFavorite={() => void toggleFavorite(loc)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {visible.map((loc) => (
            <LocationCard
              key={loc.id}
              location={loc}
              media={mediaByLocation[loc.id] ?? []}
              nextDate={nextDates[loc.id]}
              favorite={favIds.has(loc.id)}
              onToggleFavorite={() => void toggleFavorite(loc)}
            />
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a place" size="lg">
        {coupleId && user && (
          <LocationForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Your partner'}
            initialCoords={null}
            onCancel={() => setAddOpen(false)}
            onSaved={(loc) => {
              setAddOpen(false);
              navigate(`/map/${loc.id}`);
            }}
          />
        )}
      </Modal>
      <Modal open={dateOpen} onClose={() => setDateOpen(false)} title="Plan a new date" size="md">
        {coupleId && user && (
          <DateForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Someone'}
            locations={locations.map(({ id, name }) => ({ id, name }))}
            onCancel={() => setDateOpen(false)}
            onSaved={(date) => {
              setDateOpen(false);
              navigate(`/calendar/${date.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
