import { z } from 'zod';
import { country, fold } from './countries';
import { fetchJson } from './net';

const Nominatim = z.array(z.object({ lat: z.string(), lon: z.string(), display_name: z.string() }));

export interface Place {
  lat: number;
  lon: number;
  name: string;
}

/** Finds a region, island or city within a country on OpenStreetMap (Nominatim). */
export async function geocodeRegion(iso: string, region: string): Promise<Place | null> {
  const q = region.trim();
  if (q.length < 2) return null;
  const local = localMatch(iso, q);
  try {
    const url =
      'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pl' +
      `&countrycodes=${iso.toLowerCase()}&q=${encodeURIComponent(q)}`;
    const hit = Nominatim.parse(await fetchJson(url, 6000))[0];
    if (hit) return { lat: Number(hit.lat), lon: Number(hit.lon), name: hit.display_name.split(',')[0] };
  } catch {
    // Offline or rate-limited: fall back to the app's own city list.
  }
  return local;
}

/** Matches one of the country's biggest cities or its capital, offline. */
export function localMatch(iso: string, region: string): Place | null {
  const c = country(iso);
  if (!c) return null;
  const q = fold(region);
  const city = c.cities.find((x) => fold(x.name) === q);
  if (city) return { lat: city.lat, lon: city.lon, name: city.name };
  if (fold(c.capitalPl) === q || fold(c.capital) === q) return { lat: c.capLat, lon: c.capLon, name: c.capitalPl };
  return null;
}
