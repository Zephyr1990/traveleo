import { computed, signal } from '@preact/signals';
import { country, COUNTRIES } from './countries';
import * as db from './db';
import { newId } from './id';
import type { Country, CountryStatus, CustomCollection, StatusRecord, Trip } from './types';

export const loaded = signal(false);
export const statuses = signal<Record<string, StatusRecord>>({});
export const trips = signal<Trip[]>([]);
export const collections = signal<CustomCollection[]>([]);

export function sortTrips(list: Trip[]): Trip[] {
  return [...list].sort((a, b) => b.from.localeCompare(a.from) || b.createdAt.localeCompare(a.createdAt));
}

export async function loadStore(): Promise<void> {
  const data = await db.loadAll();
  statuses.value = Object.fromEntries(data.statuses.map((s) => [s.iso, s]));
  trips.value = sortTrips(data.trips);
  collections.value = [...data.collections].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  loaded.value = true;
}

/** Countries marked as visited or with at least one trip. */
export const visited = computed(() => visitedSet(statuses.value, trips.value));

export function visitedSet(s: Record<string, StatusRecord>, t: readonly Trip[]): Set<string> {
  const out = new Set<string>();
  for (const r of Object.values(s)) if (r.status === 'visited') out.add(r.iso);
  for (const trip of t) out.add(trip.iso);
  return out;
}

export const wished = computed(() => {
  const v = visited.value;
  return new Set(Object.values(statuses.value).filter((r) => r.status === 'wish' && !v.has(r.iso)).map((r) => r.iso));
});

export function statusOf(iso: string): CountryStatus | null {
  if (visited.value.has(iso)) return 'visited';
  return statuses.value[iso]?.status === 'wish' ? 'wish' : null;
}

/** The user's score when set, else the app's. */
export function scoreOf(c: Country, s: Record<string, StatusRecord> = statuses.value): number {
  return s[c.iso]?.score ?? c.score;
}

export function isOwnScore(iso: string): boolean {
  return statuses.value[iso]?.score != null;
}

async function updateStatus(iso: string, patch: Partial<Pick<StatusRecord, 'status' | 'score'>>): Promise<void> {
  const prev = statuses.value[iso] ?? { iso, status: null, score: null, updatedAt: '' };
  const next: StatusRecord = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  statuses.value = { ...statuses.value, [iso]: next };
  await db.putStatus(next);
}

export function setStatus(iso: string, status: CountryStatus | null): Promise<void> {
  return updateStatus(iso, { status });
}

export function setScore(iso: string, score: number | null): Promise<void> {
  return updateStatus(iso, { score });
}

export function tripsOf(iso: string): Trip[] {
  return trips.value.filter((t) => t.iso === iso);
}

export async function saveTrip(input: Omit<Trip, 'id' | 'createdAt' | 'updatedAt'> & { id?: string | null }): Promise<Trip> {
  const now = new Date().toISOString();
  const prev = input.id ? trips.value.find((t) => t.id === input.id) : undefined;
  const trip: Trip = {
    id: prev?.id ?? newId(),
    iso: input.iso,
    region: input.region.trim(),
    from: input.from,
    to: input.to,
    lat: input.lat,
    lon: input.lon,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  trips.value = sortTrips([...trips.value.filter((t) => t.id !== trip.id), trip]);
  await db.putTrip(trip);
  return trip;
}

export async function deleteTrip(id: string): Promise<void> {
  trips.value = trips.value.filter((t) => t.id !== id);
  await db.removeTrip(id);
}

export async function saveCollection(input: { id?: string | null; name: string; isos: string[] }): Promise<CustomCollection> {
  const now = new Date().toISOString();
  const prev = input.id ? collections.value.find((c) => c.id === input.id) : undefined;
  const c: CustomCollection = {
    id: prev?.id ?? newId(),
    name: input.name.trim(),
    isos: [...new Set(input.isos)].filter((iso) => country(iso)),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  collections.value = prev ? collections.value.map((x) => (x.id === c.id ? c : x)) : [...collections.value, c];
  await db.putCollection(c);
  return c;
}

export async function deleteCollection(id: string): Promise<void> {
  collections.value = collections.value.filter((c) => c.id !== id);
  await db.removeCollection(id);
}

export async function replaceAllData(data: { statuses: StatusRecord[]; trips: Trip[]; collections: CustomCollection[] }): Promise<void> {
  await db.replaceAll(data);
  await loadStore();
}

/** Countries the user wants to visit and has not visited yet, best first. */
export const nextGoals = computed(() => {
  const s = statuses.value;
  const w = wished.value;
  return COUNTRIES.filter((c) => w.has(c.iso)).sort((a, b) => scoreOf(b, s) - scoreOf(a, s) || a.name.localeCompare(b.name, 'pl'));
});

/** Countries marked visited without any trip in the passport. */
export const markedOnly = computed(() => {
  const tripIsos = new Set(trips.value.map((t) => t.iso));
  return new Set([...visited.value].filter((iso) => !tripIsos.has(iso)));
});
