import { useEffect, useId, useState } from 'react';
import { MapPin } from 'lucide-react';
import { coordinatesFromGoogleMapsLink, reverseGeocode, searchPlaces, type GeocodeResult } from '../../lib/geocoding';
import { supabase } from '../../lib/supabase';
import { Button } from '../ui/Button';
import { MapView } from '../map/MapView';

export interface Pin {
  lat: number;
  lng: number;
  /** Only known when the pin came from a search result. */
  address?: string;
}

/** "Where" as free text, with an optional exact pin on the map. */
export function PlaceField({
  text,
  onTextChange,
  pin,
  onPinChange,
  removable,
  suggestions
}: {
  text: string;
  onTextChange: (text: string) => void;
  pin: Pin | null;
  onPinChange: (pin: Pin | null) => void;
  /** True for a pin set just now; saved pins are not removed from here. */
  removable: boolean;
  suggestions: string[];
}) {
  const listId = useId();
  const [mapOpen, setMapOpen] = useState(false);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Old results belong to the old text.
  useEffect(() => {
    setResults([]);
    setMessage(null);
  }, [text]);

  const search = async () => {
    const term = text.trim();
    if (term.length < 2) {
      setMessage('Type a place above first, or just tap the map.');
      return;
    }
    setSearching(true);
    setMessage(null);
    try {
      let coords = coordinatesFromGoogleMapsLink(term);
      if (/^https?:\/\//i.test(term) && !coords) {
        const { data, error } = await supabase.functions.invoke<{ latitude: number; longitude: number }>(
          'resolve-google-maps-link',
          { body: { link: term } }
        );
        if (error || !data) {
          const status = (error as { context?: { status?: number } } | null)?.context?.status;
          throw new Error(status === 404
            ? 'Google Maps link support is not deployed yet. Try a full Maps URL or coordinates.'
            : 'Could not read that Google Maps link. Try a full Maps URL or latitude, longitude.');
        }
        coords = data;
      }
      if (coords) {
        const address = await reverseGeocode(coords.latitude, coords.longitude);
        onPinChange({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)), address: address ?? undefined });
        onTextChange(address ?? `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
        setResults([]);
        setMessage('Pinned from Google Maps.');
        return;
      }

      const found = await searchPlaces(term);
      setResults(found);
      if (found.length === 0) setMessage('Not found on the map. Zoom in and tap the spot instead.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Search is unavailable right now. Zoom in and tap the spot instead.');
    } finally {
      setSearching(false);
    }
  };

  const useMyLocation = () => {
    const fail = () => setMessage('Could not get your location. Tap the spot on the map instead.');
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(
      (pos) => onPinChange({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      fail,
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="mb-1.5 text-sm font-medium text-charcoal-light">Where</p>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              value={text}
              onChange={(event) => onTextChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void search();
                }
              }}
              placeholder="Search a place or paste a Google Maps link"
              maxLength={120}
              list={listId}
              autoComplete="off"
              className="min-h-12 w-full rounded-field border border-sand bg-paper px-4 py-3 text-base text-ink placeholder:text-muted/75 transition focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/20"
            />
          </div>
          <Button type="button" size="sm" variant="secondary" loading={searching} onClick={() => void search()}>Search</Button>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text.trim() || 'General Santos City')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-rose-200 bg-white px-3 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
            aria-label="Search this place in Google Maps"
          >
            Gmaps
          </a>
        </div>
      </div>
      <datalist id={listId}>
        {suggestions.map((name, i) => (
          <option key={`${name}-${i}`} value={name} />
        ))}
      </datalist>
      {message && <p role="status" className="text-xs text-charcoal-muted">{message}</p>}
      {results.length > 0 && (
        <ul className="max-h-44 overflow-y-auto rounded-2xl border border-beige bg-white shadow-card">
          {results.map((r, i) => (
            <li key={`${r.latitude}-${r.longitude}-${i}`}>
              <button
                type="button"
                onClick={() => {
                  onPinChange({ lat: r.latitude, lng: r.longitude, address: r.displayName });
                  setResults([]);
                  setMessage('Pin added from search.');
                }}
                className="flex min-h-11 w-full items-start gap-2 border-b border-beige/60 px-3.5 py-2.5 text-left text-sm text-charcoal-light last:border-0 hover:bg-cream"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{r.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" variant="secondary" className="w-full" aria-expanded={mapOpen} onClick={() => setMapOpen((v) => !v)}>
        <MapPin className="h-4 w-4" />
        {mapOpen ? 'Hide map' : pin ? 'Pinned. Change the spot' : 'Pin the exact spot'}
      </Button>

      {mapOpen && (
        <div className="space-y-2">
          <p className="text-sm text-muted">{pin ? 'Tap again to move the pin.' : 'Tap the map to drop a pin.'}</p>
          <MapView
            locations={[]}
            pickMode
            pickedCoords={pin}
            onPick={(lat, lng) => onPinChange({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) })}
            className="h-64"
          />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={useMyLocation}>
              <MapPin className="h-4 w-4" /> I'm here
            </Button>
            <Button type="button" variant="secondary" onClick={() => setMapOpen(false)}>Done</Button>
          </div>
          {pin && removable && (
            <Button type="button" variant="ghost" className="w-full" onClick={() => onPinChange(null)}>
              Remove pin
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
