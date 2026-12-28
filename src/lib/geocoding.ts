export interface GeocodeResult {
  displayName: string;
  latitude: number;
  longitude: number;
  type?: string;
}

export function coordinatesFromGoogleMapsLink(input: string): { latitude: number; longitude: number } | null {
  const value = input.trim();
  if (!value) return null;

  const isCoordinatePair = (text: string) => {
    const match = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
  };

  const rawCoordinates = isCoordinatePair(value);
  if (rawCoordinates) return rawCoordinates;

  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host !== 'google.com' && !host.endsWith('.google.com') && host !== 'maps.app.goo.gl' && host !== 'goo.gl') {
      return null;
    }

    const queryCoordinates = ['q', 'query', 'll', 'center', 'destination', 'origin']
      .map((key) => isCoordinatePair(url.searchParams.get(key) ?? ''))
      .find(Boolean);
    if (queryCoordinates) return queryCoordinates;

    const patterns = [
      /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
      /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/
    ];
    for (const pattern of patterns) {
      const match = url.href.match(pattern);
      if (!match) continue;
      const coords = isCoordinatePair(`${match[1]},${match[2]}`);
      if (coords) return coords;
    }
  } catch {
    return null;
  }

  return null;
}

const NOMINATIM = 'https://nominatim.openstreetmap.org';

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json', 'Accept-Language': 'en' }
  });
  if (!res.ok) throw new Error('Location search is unavailable right now.');
  const data = (await res.json()) as Array<{ display_name: string; lat: string; lon: string; type?: string }>;
  return data.map((item) => ({
    displayName: item.display_name,
    latitude: Number(item.lat),
    longitude: Number(item.lon),
    type: item.type
  }));
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  const url = `${NOMINATIM}/reverse?format=jsonv2&zoom=16&lat=${latitude}&lon=${longitude}`;
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'en' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string };
    return data.display_name ?? null;
  } catch {
    return null;
  }
}
