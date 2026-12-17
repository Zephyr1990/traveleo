import { COUNTRIES } from './countries';
import { MONTHS_SHORT } from './dates';
import { ekuz, flightTime, likePoland, visaFree } from './travel';
import type { Country } from './types';

export type Toggle = 'visaFree' | 'likePl' | 'ekuz' | 'warm' | 'unvisited';

export interface FinderFilters {
  min: 7 | 8 | 9 | 10;
  /** 1-12, or 0 for any month. */
  month: number;
  /** Max flight hours; 99 for any. */
  flight: 4 | 8 | 99;
  toggles: Record<Toggle, boolean>;
}

export const TOGGLES: { id: Toggle; label: string }[] = [
  { id: 'visaFree', label: 'Bez wizy' },
  { id: 'likePl', label: 'Wtyczka i ruch jak w PL' },
  { id: 'ekuz', label: 'Działa EKUZ' },
  { id: 'warm', label: 'Ciepło 20°C+' },
  { id: 'unvisited', label: 'Tylko nieodwiedzone' },
];

export function defaultFilters(now = new Date()): FinderFilters {
  return {
    min: 9,
    month: now.getMonth() + 1,
    flight: 99,
    toggles: { visaFree: false, likePl: false, ekuz: false, warm: false, unvisited: true },
  };
}

export interface FinderResult {
  country: Country;
  score: number;
  hours: number;
  why: string;
}

export function findDestinations(
  f: FinderFilters,
  scoreOf: (c: Country) => number,
  visited: ReadonlySet<string>,
): FinderResult[] {
  const t = f.toggles;
  return COUNTRIES.filter((c) => c.iso !== 'PL')
    .map((c) => ({ c, score: scoreOf(c), hours: flightTime(c) }))
    .filter(({ c, score, hours }) => {
      if (score < f.min) return false;
      if (f.month && !c.best.includes(f.month)) return false;
      if (hours > f.flight) return false;
      if (t.visaFree && !visaFree(c)) return false;
      if (t.likePl && !likePoland(c)) return false;
      if (t.ekuz && !ekuz(c)) return false;
      if (t.warm && (f.month ? c.temps[f.month - 1] < 20 : Math.max(...c.temps) < 20)) return false;
      if (t.unvisited && visited.has(c.iso)) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score || a.hours - b.hours || a.c.name.localeCompare(b.c.name, 'pl'))
    .map(({ c, score, hours }) => ({
      country: c,
      score,
      hours,
      why: [
        f.month ? `${MONTHS_SHORT[f.month - 1].toLowerCase()}: dobry termin, ${c.temps[f.month - 1]}°C` : null,
        likePoland(c) ? 'jak w PL' : null,
        ekuz(c) ? 'EKUZ ✓' : 'bez EKUZ',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
}
