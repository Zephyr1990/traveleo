import { geoArea, geoCentroid, geoContains, geoDistance } from 'd3-geo';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { feature, mesh } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import regionsText from '../data/curated/regions.txt?raw';
import { fold } from './countries';
import { CuratedError, parseMonths } from './curated';

/**
 * Countries split into areas for one calm two-week trip (with a route), instead of tourist regions.
 * Keep in sync with AREA_COUNTRIES in scripts/build-regions.mjs.
 */
export const AREA_COUNTRIES: ReadonlySet<string> = new Set(['US', 'CA', 'AU', 'TH', 'VN', 'ID', 'PH', 'MY', 'KH']);

export interface Region {
  iso: string;
  id: string;
  /** "ES/kanary": unique across countries. */
  key: string;
  /** 1-based position within its country, used for the numbered markers. */
  n: number;
  name: string;
  score: number;
  /** How many days to plan, e.g. "7-10" or "14". */
  days: string;
  best: number[];
  airports: string[];
  aliases: string[];
  description: string;
  why: string;
  /** A two-week trip area (USA, Canada, ...) rather than a tourist region. */
  area: boolean;
}

export function regionKey(iso: string, id: string): string {
  return `${iso}/${id}`;
}

/** Parses regions.txt: ISO|id|name|score|days|best months|airports|units|aliases|description|reason. */
export function parseRegions(text: string): Region[] {
  const out: Region[] = [];
  const seen = new Set<string>();
  const perCountry = new Map<string, number>();
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const f = line.split('|').map((s) => s.trim());
    try {
      if (f.length !== 11) throw new CuratedError(`expected 11 fields, got ${f.length}`);
      const [iso, id, name, score, days, best, airports, , aliases, description, why] = f;
      if (!/^[A-Z]{2}$/.test(iso)) throw new CuratedError(`bad iso "${iso}"`);
      if (id === '-') continue;
      if (!/^[a-z0-9-]+$/.test(id)) throw new CuratedError(`bad id "${id}"`);
      const key = regionKey(iso, id);
      if (seen.has(key)) throw new CuratedError(`duplicate ${key}`);
      seen.add(key);
      const s = Number(score);
      if (!Number.isInteger(s) || s < 1 || s > 10) throw new CuratedError(`bad score "${score}"`);
      if (!/^\d{1,2}(-\d{1,2})?$/.test(days)) throw new CuratedError(`bad days "${days}"`);
      if (!name || !description || !why) throw new CuratedError('empty name, description or reason');
      const n = (perCountry.get(iso) ?? 0) + 1;
      perCountry.set(iso, n);
      out.push({
        iso,
        id,
        key,
        n,
        name,
        score: s,
        days,
        best: parseMonths(best),
        airports: airports.split(',').map((a) => a.trim()).filter(Boolean),
        aliases: aliases.split(';').map((a) => a.trim()).filter(Boolean),
        description,
        why,
        area: AREA_COUNTRIES.has(iso),
      });
    } catch (e) {
      throw new CuratedError(`regions.txt line ${i + 1}: ${(e as Error).message}`);
    }
  }
  return out;
}

export const REGIONS: readonly Region[] = parseRegions(regionsText);

const BY_COUNTRY = new Map<string, Region[]>();
for (const r of REGIONS) BY_COUNTRY.set(r.iso, [...(BY_COUNTRY.get(r.iso) ?? []), r]);
const BY_KEY = new Map(REGIONS.map((r) => [r.key, r]));

export function regionsOf(iso: string): readonly Region[] {
  return BY_COUNTRY.get(iso) ?? [];
}

export function region(key: string): Region | undefined {
  return BY_KEY.get(key);
}

export function hasRegions(iso: string): boolean {
  return BY_COUNTRY.has(iso);
}

/** "Region" or "Obszar", for headings and tags. */
export function regionWord(iso: string): { one: string; many: string } {
  return AREA_COUNTRIES.has(iso) ? { one: 'obszar', many: 'obszary na 2 tygodnie' } : { one: 'region', many: 'regiony' };
}

// ---- Boundaries --------------------------------------------------------------------------------

export type RegionShape = Feature<Polygon | MultiPolygon, { id: string }>;

export interface RegionMap {
  shapes: RegionShape[];
  /** Borders between neighbouring regions (no coastlines). */
  borders: MultiLineString;
}

const SHAPE_FILES = import.meta.glob<Topology>('../data/regions/*.json', { import: 'default' });
const shapeCache = new Map<string, Promise<RegionMap | null>>();

/** Region boundaries of one country (a separate download per country); null when it has none. */
export function loadRegionMap(iso: string): Promise<RegionMap | null> {
  let p = shapeCache.get(iso);
  if (!p) {
    const load = SHAPE_FILES[`../data/regions/${iso}.json`];
    p = load
      ? load().then((topo) => {
          const fc = feature(topo, topo.objects.regions) as FeatureCollection<Polygon | MultiPolygon, { id: string }>;
          return { shapes: fc.features as RegionShape[], borders: mesh(topo, topo.objects.regions as never, (a, b) => a !== b) };
        })
      : Promise.resolve(null);
    shapeCache.set(iso, p);
  }
  return p;
}

/** The largest polygon of a region: where its marker goes. */
export function mainPart(shape: RegionShape): Feature<Polygon> {
  const g = shape.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best: Feature<Polygon> | null = null;
  let bestArea = -1;
  for (const coords of polys) {
    const f: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: coords } };
    const a = geoArea(f);
    if (a > bestArea) [best, bestArea] = [f, a];
  }
  return best!;
}

/** Where to put a region's marker: the centroid of its largest part. */
export function labelPoint(shape: RegionShape): [number, number] {
  return geoCentroid(mainPart(shape));
}

const EARTH_KM = 6371;

/** Distance in km from a point to the nearest vertex of a shape (good enough for coasts and borders). */
export function distanceToShapeKm(shape: RegionShape, lon: number, lat: number): number {
  const g = shape.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = Infinity;
  for (const poly of polys) for (const ring of poly) for (const p of ring) best = Math.min(best, geoDistance([lon, lat], p as [number, number]));
  return best * EARTH_KM;
}

/**
 * The region a point lies in. Boundaries are simplified, so a point on the coast may fall just
 * outside: then the nearest region within `toleranceKm` counts.
 */
export function regionAt(shapes: readonly RegionShape[], lon: number, lat: number, toleranceKm = 40): string | null {
  for (const s of shapes) if (geoContains(s, [lon, lat])) return s.properties.id;
  let best: string | null = null;
  let bestKm = toleranceKm;
  for (const s of shapes) {
    const km = distanceToShapeKm(s, lon, lat);
    if (km <= bestKm) [best, bestKm] = [s.properties.id, km];
  }
  return best;
}

function words(text: string): string {
  return ` ${fold(text).replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/**
 * The region named in free text ("Teneryfa, Puerto de la Cruz" finds the Canary Islands).
 * Names and aliases must match whole words; the longest match wins.
 */
export function regionFromText(regions: readonly Region[], text: string): string | null {
  const hay = words(text);
  if (hay.trim() === '') return null;
  let best: string | null = null;
  let bestLen = 0;
  for (const r of regions) {
    for (const name of [r.name, ...r.aliases]) {
      const needle = words(name);
      if (needle.trim() && hay.includes(needle) && needle.length > bestLen) [best, bestLen] = [r.id, needle.length];
    }
  }
  return best;
}

/** The region of a trip: from what the user typed, else from where the place was found on the map. */
export function tripRegionId(
  trip: { region: string; lat: number | null; lon: number | null },
  regions: readonly Region[],
  shapes: readonly RegionShape[] | null,
): string | null {
  const byText = regionFromText(regions, trip.region);
  if (byText) return byText;
  if (shapes && trip.lat != null && trip.lon != null) return regionAt(shapes, trip.lon, trip.lat);
  return null;
}
