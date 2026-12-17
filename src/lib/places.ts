import { fold } from './countries';
import { CuratedError } from './curated';

export const ATTRACTION_TYPES = ['miasto', 'zabytek', 'muzeum', 'natura', 'gory', 'plaza'] as const;
export type AttractionType = (typeof ATTRACTION_TYPES)[number];

export interface Attraction {
  /** "ES/sagrada-familia": unique across countries, used for the "seen" tick. */
  key: string;
  iso: string;
  /** Region id, or null for a country without regions. */
  region: string | null;
  /** Shown on the country card of a country with regions. */
  top: boolean;
  name: string;
  /** Town or island, shown under the name. */
  place: string;
  type: AttractionType;
  description: string;
  wiki: { lang: 'pl' | 'en'; title: string };
  lat: number;
  lon: number;
}

export interface RouteStop {
  region: string;
  name: string;
  /** Nights there; 0 marks the end of the route (flight home). */
  nights: number;
  note: string;
  lat: number;
  lon: number;
}

export interface Places {
  attractions: Attraction[];
  routes: Map<string, RouteStop[]>;
}

export function slug(text: string): string {
  return fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function coord(text: string, max: number, what: string): number {
  const n = Number(text);
  if (!text || !Number.isFinite(n) || Math.abs(n) > max) throw new CuratedError(`bad ${what} "${text}"`);
  return n;
}

/**
 * Parses src/data/places/<ISO>.txt. Lines:
 *   A|region or -|* when shown on the country card|name|place|type|description|pl:Wikipedia title|lat|lon
 *   R|region|stop|nights|note|lat|lon
 */
export function parsePlaces(iso: string, text: string): Places {
  const attractions: Attraction[] = [];
  const routes = new Map<string, RouteStop[]>();
  const keys = new Set<string>();
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const f = line.split('|').map((s) => s.trim());
    try {
      if (f[0] === 'A') {
        if (f.length !== 10) throw new CuratedError(`expected 10 fields, got ${f.length}`);
        const [, region, top, name, place, type, description, wiki, lat, lon] = f;
        if (top !== '*' && top !== '') throw new CuratedError(`bad top mark "${top}"`);
        if (!(ATTRACTION_TYPES as readonly string[]).includes(type)) throw new CuratedError(`bad type "${type}"`);
        const w = /^(pl|en):(.+)$/.exec(wiki);
        if (!w) throw new CuratedError(`bad wikipedia "${wiki}"`);
        if (!name || !place || !description) throw new CuratedError('empty name, place or description');
        const key = `${iso}/${slug(name)}`;
        if (keys.has(key)) throw new CuratedError(`duplicate ${key}`);
        keys.add(key);
        attractions.push({
          key,
          iso,
          region: region === '-' ? null : region,
          top: top === '*',
          name,
          place,
          type: type as AttractionType,
          description,
          wiki: { lang: w[1] as 'pl' | 'en', title: w[2] },
          lat: coord(lat, 90, 'lat'),
          lon: coord(lon, 180, 'lon'),
        });
      } else if (f[0] === 'R') {
        if (f.length !== 7) throw new CuratedError(`expected 7 fields, got ${f.length}`);
        const [, region, name, nights, note, lat, lon] = f;
        const n = Number(nights);
        if (!Number.isInteger(n) || n < 0 || n > 14) throw new CuratedError(`bad nights "${nights}"`);
        if (!name) throw new CuratedError('empty stop name');
        const list = routes.get(region) ?? [];
        list.push({ region, name, nights: n, note, lat: coord(lat, 90, 'lat'), lon: coord(lon, 180, 'lon') });
        routes.set(region, list);
      } else {
        throw new CuratedError(`unknown line type "${f[0]}"`);
      }
    } catch (e) {
      throw new CuratedError(`places/${iso}.txt line ${i + 1}: ${(e as Error).message}`);
    }
  }
  return { attractions, routes };
}

const FILES = import.meta.glob<string>('../data/places/*.txt', { query: '?raw', import: 'default' });
const cache = new Map<string, Promise<Places>>();

const EMPTY: Places = { attractions: [], routes: new Map() };

export function hasPlaces(iso: string): boolean {
  return `../data/places/${iso}.txt` in FILES;
}

/** Attractions and routes of one country, loaded on first use. */
export function loadPlaces(iso: string): Promise<Places> {
  let p = cache.get(iso);
  if (!p) {
    const load = FILES[`../data/places/${iso}.txt`];
    p = load ? load().then((text) => parsePlaces(iso, text)) : Promise.resolve(EMPTY);
    cache.set(iso, p);
  }
  return p;
}

/** What the country card lists: the top picks when the country has regions, else everything. */
export function countryAttractions(p: Places, withRegions: boolean): Attraction[] {
  return withRegions ? p.attractions.filter((a) => a.top) : p.attractions;
}

export function regionAttractions(p: Places, regionId: string): Attraction[] {
  return p.attractions.filter((a) => a.region === regionId);
}

/** Search link: opens the article when the title exists, else Wikipedia's search results (never a dead link). */
export function wikiUrl(a: Pick<Attraction, 'wiki'>): string {
  const { lang, title } = a.wiki;
  const page = lang === 'pl' ? 'Specjalna:Szukaj' : 'Special:Search';
  return `https://${lang}.wikipedia.org/w/index.php?title=${encodeURIComponent(page)}&search=${encodeURIComponent(title)}&go=Go`;
}

export function mapsUrl(a: Pick<Attraction, 'name' | 'place'>): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.name}, ${a.place}`)}`;
}

/** Total nights of a route and the day the trip ends. */
export function routeLength(stops: readonly RouteStop[]): { nights: number; days: number } {
  const nights = stops.reduce((s, x) => s + x.nights, 0);
  return { nights, days: nights + 1 };
}
