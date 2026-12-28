import { handleOptions, json } from '../_shared/cors.ts';
import { getAuthedUser } from '../_shared/supabase.ts';

function googleMapsHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'google.com' || host.endsWith('.google.com') || host === 'goo.gl' || host === 'maps.app.goo.gl';
}

function coordinatesFromUrl(value: string): { latitude: number; longitude: number } | null {
  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
  }
  return null;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    if (!(await getAuthedUser(req))) return json({ error: 'Unauthorized' }, 401);

    const body = (await req.json()) as { link?: unknown };
    if (typeof body.link !== 'string' || body.link.length > 2048) {
      return json({ error: 'A valid Google Maps link is required.' }, 400);
    }

    let current: URL;
    try {
      current = new URL(body.link);
    } catch {
      return json({ error: 'The link is not a valid URL.' }, 400);
    }
    if (current.protocol !== 'https:' || !googleMapsHost(current.hostname) || current.username || current.password) {
      return json({ error: 'Only Google Maps links can be resolved.' }, 400);
    }

    for (let hop = 0; hop < 8; hop += 1) {
      const coordinates = coordinatesFromUrl(current.href);
      if (coordinates) return json(coordinates);

      const response = await fetch(current, { method: 'GET', redirect: 'manual' });
      const location = response.headers.get('location');
      if (!location) return json({ error: 'The Google Maps link did not include coordinates.' }, 422);

      const next = new URL(location, current);
      if (next.protocol !== 'https:' || !googleMapsHost(next.hostname) || next.username || next.password) {
        return json({ error: 'The link redirected outside Google Maps.' }, 400);
      }
      current = next;
    }

    return json({ error: 'Too many redirects while resolving the Google Maps link.' }, 422);
  } catch (error) {
    console.error('Could not resolve Google Maps link', error);
    return json({ error: 'Could not resolve the Google Maps link.' }, 500);
  }
});
