import { computed, effect, signal } from '@preact/signals';
import { hasRegions, loadRegionMap, regionKey, regionsOf, tripRegionId } from './regions';
import { trips } from './store';
import type { Trip } from './types';

/** The region key of each trip that lies in a known region, by trip id. */
export async function computeTripRegions(list: readonly Trip[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const isos = [...new Set(list.map((t) => t.iso))].filter(hasRegions);
  await Promise.all(
    isos.map(async (iso) => {
      const map = await loadRegionMap(iso).catch(() => null);
      for (const t of list) {
        if (t.iso !== iso) continue;
        const id = tripRegionId(t, regionsOf(iso), map?.shapes ?? null);
        if (id) out[t.id] = regionKey(iso, id);
      }
    }),
  );
  return out;
}

/** Trip id to region key; filled in the background, because region maps load on demand. */
export const tripRegions = signal<Record<string, string>>({});

let run = 0;
effect(() => {
  const list = trips.value;
  const mine = ++run;
  void computeTripRegions(list).then((r) => {
    if (mine === run) tripRegions.value = r;
  });
});

/** Regions with at least one trip. */
export const visitedRegions = computed(() => new Set(Object.values(tripRegions.value)));

export function tripsInRegion(key: string): Trip[] {
  const map = tripRegions.value;
  return trips.value.filter((t) => map[t.id] === key);
}
