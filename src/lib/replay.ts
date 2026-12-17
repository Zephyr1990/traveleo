import { country } from './countries';
import { distanceKm } from './geo';
import { WARSAW } from './countries';
import { tripPoint, type TripPoint } from './stats';
import type { Trip } from './types';

export interface ReplayYear {
  year: number;
  /** Trips that started this year with where they went. */
  trips: { trip: Trip; point: TripPoint; km: number }[];
  /** Countries visited before this year (including ones marked visited without dates). */
  before: Set<string>;
  /** Countries visited for the first time this year. */
  added: Set<string>;
  /** All countries visited by the end of this year. */
  total: number;
  /** Warsaw and back for this year's trips. */
  km: number;
}

/** One frame per calendar year from the first trip to the last, empty years included. */
export function replayYears(trips: readonly Trip[], markedOnly: ReadonlySet<string>): ReplayYear[] {
  if (!trips.length) return [];
  const ordered = [...trips].sort((a, b) => a.from.localeCompare(b.from));
  const first = Number(ordered[0].from.slice(0, 4));
  const last = Number(ordered[ordered.length - 1].from.slice(0, 4));
  const seen = new Set([...markedOnly].filter((iso) => !trips.some((t) => t.iso === iso)));
  const out: ReplayYear[] = [];
  for (let year = first; year <= last; year++) {
    const list = ordered.filter((t) => Number(t.from.slice(0, 4)) === year);
    const before = new Set(seen);
    const added = new Set<string>();
    for (const t of list) {
      if (!seen.has(t.iso) && country(t.iso)) added.add(t.iso);
      seen.add(t.iso);
    }
    const items = list.map((trip) => {
      const point = tripPoint(trip);
      return { trip, point, km: distanceKm(WARSAW, point) };
    });
    out.push({ year, trips: items, before, added, total: seen.size, km: items.reduce((s, x) => s + 2 * x.km, 0) });
  }
  return out;
}
