import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, Crosshair } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { coordinatesFromGoogleMapsLink, searchPlaces, reverseGeocode, type GeocodeResult } from '../../lib/geocoding';
import { CATEGORY_META, normalizeLocationCategory, toDateInput } from '../../lib/utils';
import { logActivity } from '../../lib/activity';
import { notifyPartner } from '../../lib/notifications';
import type { LocationCategory, LocationRow, MusicRow } from '../../types';
import { Input, Select, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { MapView } from './MapView';
import { useToast } from '../../contexts/ToastContext';
import { MusicManager } from '../media/MusicManager';
import { EMPTY_MUSIC_DRAFT, saveMusicDraft, validateMusicDraft, type MusicDraft } from '../../lib/music';
import { MusicDraftField } from '../media/MusicDraftField';

export interface LocationFormValues {
  name: string;
  category: LocationCategory;
  address: string;
  description: string;
  why_here: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  estimated_budget: number | null;
  target_date: string | null;
}

const EMPTY: LocationFormValues = {
  name: '',
  category: 'saved',
  address: '',
  description: '',
  why_here: '',
  country: '',
  latitude: null,
  longitude: null,
  estimated_budget: null,
  target_date: null
};

export function LocationForm({
  coupleId,
  userId,
  actorName,
  editing,
  initialCategory = 'saved',
  initialCoords,
  initialName,
  initialAddress,
  onSaved,
  onCancel
}: {
  coupleId: string;
  userId: string;
  actorName: string;
  editing?: LocationRow | null;
  initialCategory?: LocationCategory;
  initialCoords?: { lat: number; lng: number } | null;
  initialName?: string;
  initialAddress?: string;
  onSaved: (location: LocationRow) => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [values, setValues] = useState<LocationFormValues>(() =>
    editing
      ? {
          name: editing.name,
          category: normalizeLocationCategory(editing.category),
          address: editing.address ?? '',
          description: editing.description ?? '',
          why_here: editing.why_here ?? '',
          country: editing.country ?? '',
          latitude: editing.latitude,
          longitude: editing.longitude,
          estimated_budget: editing.estimated_budget,
          target_date: editing.target_date
        }
      : {
          ...EMPTY,
          category: initialCategory,
          name: initialName ?? '',
          address: initialAddress ?? '',
          latitude: initialCoords?.lat ?? null,
          longitude: initialCoords?.lng ?? null
        }
  );

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [musicDraft, setMusicDraft] = useState<MusicDraft>(EMPTY_MUSIC_DRAFT);
  const [createdLocation, setCreatedLocation] = useState<LocationRow | null>(null);
  const [createdMusic, setCreatedMusic] = useState<MusicRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const refreshCreatedMusic = async (locationId: string) => {
    const { data, error: musicError } = await supabase
      .from('music')
      .select('*')
      .eq('location_id', locationId)
      .order('created_at', { ascending: true });
    if (musicError) {
      toast(musicError.message, 'error');
      return;
    }
    setCreatedMusic((data as MusicRow[] | null) ?? []);
  };

  useEffect(() => {
    setValues((prev) => {
      if (prev.latitude === null && prev.longitude === null && initialCoords) {
        return { ...prev, latitude: initialCoords.lat, longitude: initialCoords.lng };
      }
      return prev;
    });
  }, [initialCoords]);

  const set = <K extends keyof LocationFormValues>(key: K, value: LocationFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const runSearch = async () => {
    const searchTerm = query.trim();
    if (searchTerm.length < 2) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setSearchError(null);
    try {
      let coords = coordinatesFromGoogleMapsLink(searchTerm);
      if (/^https?:\/\//i.test(searchTerm) && !coords) {
        const { data, error: resolveError } = await supabase.functions.invoke<{
          latitude: number;
          longitude: number;
        }>('resolve-google-maps-link', { body: { link: searchTerm } });
        if (resolveError || !data) {
          const status = (resolveError as { context?: { status?: number } } | null)?.context?.status;
          throw new Error(status === 404
            ? 'Google Maps link support is not deployed yet. Paste a full Maps URL or coordinates.'
            : 'Could not read that Google Maps link. Try a full Maps URL or latitude, longitude.');
        }
        coords = data;
      }

      if (coords) {
        const address = await reverseGeocode(coords.latitude, coords.longitude);
        set('latitude', coords.latitude);
        set('longitude', coords.longitude);
        set('address', address ?? `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
        if (!values.name.trim()) set('name', address?.split(',')[0]?.trim() || 'Pinned place');
        setResults([]);
        setQuery('');
        setPickMode(false);
        return;
      }

      const found = await searchPlaces(searchTerm, controller.signal);
      setResults(found);
      if (found.length === 0) setSearchError('No places found. Try a more specific search.');
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setSearchError(err instanceof Error ? err.message : 'Search failed.');
      }
    } finally {
      setSearching(false);
    }
  };

  const chooseResult = (result: GeocodeResult) => {
    set('latitude', result.latitude);
    set('longitude', result.longitude);
    set('address', result.displayName);
    if (!values.name.trim()) {
      set('name', result.displayName.split(',')[0]?.trim() ?? '');
    }
    setResults([]);
    setQuery('');
    setPickMode(false);
  };

  const onPick = async (lat: number, lng: number) => {
    set('latitude', Number(lat.toFixed(6)));
    set('longitude', Number(lng.toFixed(6)));
    setPickMode(false);
    const address = await reverseGeocode(lat, lng);
    if (address) {
      set('address', address);
      if (!values.name.trim()) set('name', address.split(',')[0]?.trim() ?? '');
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Location access is not available on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void onPick(pos.coords.latitude, pos.coords.longitude),
      () => setError('Could not get your current location.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const submit = async () => {
    setError(null);
    if (!values.name.trim()) {
      setError('Please give this place a name.');
      return;
    }
    const musicError = validateMusicDraft(musicDraft);
    if (musicError) {
      setError(musicError);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: values.name.trim(),
        category: values.category,
        address: values.address.trim() || null,
        description: values.description.trim() || null,
        why_here: values.why_here.trim() || null,
        country: values.country.trim() || null,
        latitude: values.latitude,
        longitude: values.longitude,
        estimated_budget: values.estimated_budget,
        target_date: values.target_date || null
      };

      if (editing) {
        const { data, error: updateError } = await supabase
          .from('locations')
          .update(payload)
          .eq('id', editing.id)
          .select('*')
          .single();
        if (updateError || !data) throw new Error(updateError?.message || 'Could not update place.');
        if (musicDraft.audioFile || musicDraft.youtubeUrl.trim()) {
          try {
            await saveMusicDraft(coupleId, userId, musicDraft, { locationId: editing.id });
          } catch (err) {
            toast(err instanceof Error ? `Place saved, but music could not be added: ${err.message}` : 'Place saved, but music could not be added.', 'error');
          }
        }
        await logActivity({
          coupleId,
          userId,
          action: 'location_updated',
          entityType: 'location',
          entityId: editing.id,
          summary: `${actorName} updated ${payload.name}`
        });
        toast('Place updated', 'success');
        onSaved(data as LocationRow);
      } else {
        const { data, error: insertError } = await supabase
          .from('locations')
          .insert({ ...payload, couple_id: coupleId, created_by: userId })
          .select('*')
          .single();
        if (insertError || !data) throw new Error(insertError?.message || 'Could not save place.');

        const uploadedMusic: MusicRow[] = [];
        if (musicDraft.audioFile || musicDraft.youtubeUrl.trim()) {
          try {
            const track = await saveMusicDraft(coupleId, userId, musicDraft, { locationId: data.id });
            if (track) uploadedMusic.push(track);
          } catch (err) {
            toast(err instanceof Error ? `Place saved, but music could not be added: ${err.message}` : 'Place saved, but music could not be added.', 'error');
          }
        }

        const isDream = payload.category === 'dream';
        await logActivity({
          coupleId,
          userId,
          action: isDream ? 'dream_added' : 'location_added',
          entityType: 'location',
          entityId: data.id,
          summary: isDream
            ? `${actorName} added ${payload.name} to dream destinations`
            : `${actorName} pinned ${payload.name}`
        });
        void notifyPartner({
          coupleId,
          actorId: userId,
          type: isDream ? 'dream_added' : 'location_added',
          title: isDream ? '✨ A new dream destination was added' : '📍 A new place was added to your map',
          body: `${actorName} added ${payload.name}${payload.address ? ` · ${payload.address}` : ''}`,
          link: `/map/${data.id}`
        });
        toast(isDream ? 'Dream destination saved' : 'Place pinned', 'success');
        setCreatedMusic(uploadedMusic);
        setCreatedLocation(data as LocationRow);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  if (createdLocation) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-charcoal-light">
          <span className="font-semibold text-charcoal">{createdLocation.name}</span> is saved. Add music now, or open the place to continue.
        </p>
        <MusicManager
          coupleId={coupleId}
          owner={{ locationId: createdLocation.id }}
          userId={userId}
          tracks={createdMusic}
          onChanged={() => void refreshCreatedMusic(createdLocation.id)}
        />
        <div className="flex justify-end pt-1">
          <Button type="button" onClick={() => onSaved(createdLocation)}>Open place</Button>
        </div>
      </div>
    );
  }

  const isDream = values.category === 'dream';
  const pickedCoords =
    values.latitude !== null && values.longitude !== null
      ? { lat: values.latitude, lng: values.longitude }
      : null;

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-sm font-medium text-charcoal-light">Find a place</p>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Search a place or paste a Google Maps link…"
              className="w-full rounded-2xl border border-sand/80 bg-white/90 py-3 pl-10 pr-3 text-[15px] text-charcoal placeholder:text-charcoal-muted/70 focus:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-200/70"
            />
          </div>
          <Button type="button" variant="secondary" onClick={() => void runSearch()} loading={searching} className="shrink-0">
            Search
          </Button>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim() || 'General Santos City')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
            aria-label="Search in Google Maps"
          >
            Gmaps
          </a>
        </div>
        {searchError && <p className="mt-1.5 text-xs text-rose-600">{searchError}</p>}
        {results.length > 0 && (
          <ul className="mt-2 max-h-44 overflow-y-auto rounded-2xl border border-beige bg-white shadow-card">
            {results.map((r, i) => (
              <li key={`${r.latitude}-${r.longitude}-${i}`}>
                <button
                  type="button"
                  onClick={() => chooseResult(r)}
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

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-sm font-medium text-charcoal-light">
            {pickedCoords ? `Pinned at ${pickedCoords.lat.toFixed(4)}, ${pickedCoords.lng.toFixed(4)}` : 'No pin yet'}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setPickMode((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
                pickMode ? 'bg-rose-500 text-white' : 'bg-beige text-charcoal-light hover:bg-sand/70'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" /> {pickMode ? 'Tap map…' : 'Pick on map'}
            </button>
            <button
              type="button"
              onClick={useMyLocation}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-beige px-3 text-xs font-medium text-charcoal-light transition hover:bg-sand/70"
            >
              <MapPin className="h-3.5 w-3.5" /> My location
            </button>
          </div>
        </div>
        <MapView
          locations={editing ? [editing] : []}
          pickMode={pickMode}
          onPick={(lat, lng) => void onPick(lat, lng)}
          pickedCoords={pickedCoords}
          className="h-56"
          zoom={pickedCoords ? 12 : 5}
        />
      </div>

      <Input label="Place name" value={values.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Hill 6, Mabuhay" required />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="Category" value={values.category} onChange={(e) => set('category', e.target.value as LocationCategory)}>
          {(Object.keys(CATEGORY_META) as LocationCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_META[cat].label}
            </option>
          ))}
        </Select>
        {isDream && (
          <Input label="Country" value={values.country} onChange={(e) => set('country', e.target.value)} placeholder="e.g. Japan" />
        )}
      </div>
      <Input label="Address" value={values.address} onChange={(e) => set('address', e.target.value)} placeholder="Street, city, country" />
      <Textarea label="Description" value={values.description} onChange={(e) => set('description', e.target.value)} placeholder="What is this place like?" rows={3} />
      <MusicDraftField coupleId={coupleId} value={musicDraft} onChange={setMusicDraft} />
      <Textarea
        label={isDream ? 'Why we want to visit' : 'Why here?'}
        value={values.why_here}
        onChange={(e) => set('why_here', e.target.value)}
        placeholder={isDream ? 'What draws us there?' : 'What makes this place special to us?'}
        rows={2}
      />

      {isDream && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Estimated budget"
            type="number"
            min={0}
            step="0.01"
            value={values.estimated_budget ?? ''}
            onChange={(e) => set('estimated_budget', e.target.value === '' ? null : Number(e.target.value))}
            placeholder="0.00"
          />
          <Input
            label="Target date (optional)"
            type="date"
            value={toDateInput(values.target_date)}
            onChange={(e) => set('target_date', e.target.value || null)}
          />
        </div>
      )}

      {error && <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" onClick={() => void submit()} loading={saving}>
          {editing ? 'Save changes' : isDream ? 'Save dream' : 'Pin this place'}
        </Button>
      </div>
    </div>
  );
}
