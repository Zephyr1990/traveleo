import { z } from 'zod';
import { country, fold } from './countries';
import { fetchJson } from './net';

const Nominatim = z.array(z.object({ lat: z.string(), lon: z.string(), display_name: z.string() }));

const OpenMeteo = z.object({
  results: z.array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() })).optional(),
});

export interface Place {
  lat: number;
  lon: number;
  name: string;
}

async function nominatim(iso: string, q: string): Promise<Place | null> {
  const url =
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pl' +
    `&countrycodes=${iso.toLowerCase()}&q=${encodeURIComponent(q)}`;
  const hit = Nominatim.parse(await fetchJson(url, 6000))[0];
  return hit ? { lat: Number(hit.lat), lon: Number(hit.lon), name: hit.display_name.split(',')[0] } : null;
}

/** GeoNames via Open-Meteo: knows cities and islands (also by Polish name), not regions. */
async function openMeteo(iso: string, q: string): Promise<Place | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=1&language=pl&countryCode=${iso}&name=${encodeURIComponent(q)}`;
  const hit = OpenMeteo.parse(await fetchJson(url, 6000)).results?.[0];
  return hit ? { lat: hit.latitude, lon: hit.longitude, name: hit.name } : null;
}

/**
 * Finds a region, island or city within a country: OpenStreetMap (Nominatim) first, as it knows regions
 * like "Toskania"; then Open-Meteo's place search; then the app's own city list, which works offline.
 */
export async function geocodeRegion(iso: string, region: string): Promise<Place | null> {
  const q = region.trim();
  if (q.length < 2) return null;
  for (const source of [nominatim, openMeteo]) {
    try {
      const place = await source(iso, q);
      if (place) return place;
    } catch {
      // Offline, rate-limited or refused: try the next source.
    }
  }
  return localMatch(iso, q);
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
