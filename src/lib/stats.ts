import { CONTINENTS, COUNTRIES, country, WARSAW } from './countries';
import { distanceKm, EARTH_KM, type Point } from './geo';
import type { Continent, Trip } from './types';

export interface TripPoint extends Point {
  iso: string;
  label: string;
  /** False when the region was not found and the capital stands in for it. */
  exact: boolean;
}

/** Where a trip went: the geocoded region, else the country's capital. */
export function tripPoint(t: Trip): TripPoint {
  const c = country(t.iso);
  const label = t.region || c?.name || t.iso;
  if (t.lat != null && t.lon != null) return { lat: t.lat, lon: t.lon, iso: t.iso, label, exact: true };
  return { lat: c?.capLat ?? 0, lon: c?.capLon ?? 0, iso: t.iso, label, exact: false };
}

export interface DistanceStats {
  /** Warsaw and back for every trip, in a straight line. */
  totalKm: number;
  farthest: { km: number; label: string; iso: string } | null;
  laps: number;
}

export function distanceStats(trips: readonly Trip[]): DistanceStats {
  let totalKm = 0;
  let farthest: DistanceStats['farthest'] = null;
  for (const t of trips) {
    const p = tripPoint(t);
    const km = distanceKm(WARSAW, p);
    totalKm += 2 * km;
    if (!farthest || km > farthest.km) farthest = { km, label: p.label, iso: t.iso };
  }
  return { totalKm, farthest, laps: totalKm / EARTH_KM };
}

export interface ContinentRow {
  id: Continent;
  name: string;
  visited: number;
  total: number;
}

export function continentRows(visited: ReadonlySet<string>): ContinentRow[] {
  return CONTINENTS.map((k) => {
    const all = COUNTRIES.filter((c) => c.continent === k.id);
    return { id: k.id, name: k.name, visited: all.filter((c) => visited.has(c.iso)).length, total: all.length };
  });
}

/** Trips grouped by the year they started, newest year first. */
export function tripsByYear(trips: readonly Trip[]): { year: number; trips: Trip[] }[] {
  const map = new Map<number, Trip[]>();
  for (const t of trips) {
    const y = Number(t.from.slice(0, 4));
    map.set(y, [...(map.get(y) ?? []), t]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, list]) => ({ year, trips: list.sort((a, b) => b.from.localeCompare(a.from)) }));
}

export function lastTrip(trips: readonly Trip[]): Trip | null {
  return trips.reduce<Trip | null>((best, t) => (!best || t.from > best.from ? t : best), null);
}
