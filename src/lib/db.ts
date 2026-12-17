import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CustomCollection, RegionScore, SeenRecord, StatusRecord, Trip } from './types';

export interface CacheEntry {
  key: string;
  value: unknown;
  fetchedAt: string;
}

interface TraveleoDB extends DBSchema {
  statuses: { key: string; value: StatusRecord };
  trips: { key: string; value: Trip; indexes: { 'by-iso': string } };
  collections: { key: string; value: CustomCollection };
  cache: { key: string; value: CacheEntry };
  seen: { key: string; value: SeenRecord };
  regionScores: { key: string; value: RegionScore };
}

export const DB_NAME = 'traveleo';
export const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<TraveleoDB>> | null = null;

function db(): Promise<IDBPDatabase<TraveleoDB>> {
  dbPromise ??= openDB<TraveleoDB>(DB_NAME, DB_VERSION, {
    // Each future step only adds stores, so upgrading never touches saved trips.
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('statuses', { keyPath: 'iso' });
        const trips = database.createObjectStore('trips', { keyPath: 'id' });
        trips.createIndex('by-iso', 'iso');
        database.createObjectStore('collections', { keyPath: 'id' });
        database.createObjectStore('cache', { keyPath: 'key' });
      }
      if (oldVersion < 2) {
        database.createObjectStore('seen', { keyPath: 'key' });
        database.createObjectStore('regionScores', { keyPath: 'key' });
      }
    },
  });
  return dbPromise;
}

export interface UserData {
  statuses: StatusRecord[];
  trips: Trip[];
  collections: CustomCollection[];
  seen: SeenRecord[];
  regionScores: RegionScore[];
}

export async function loadAll(): Promise<UserData> {
  const d = await db();
  const [statuses, trips, collections, seen, regionScores] = await Promise.all([
    d.getAll('statuses'),
    d.getAll('trips'),
    d.getAll('collections'),
    d.getAll('seen'),
    d.getAll('regionScores'),
  ]);
  return { statuses, trips, collections, seen, regionScores };
}

export async function putStatus(record: StatusRecord): Promise<void> {
  await (await db()).put('statuses', record);
}

export async function putTrip(trip: Trip): Promise<void> {
  await (await db()).put('trips', trip);
}

export async function removeTrip(id: string): Promise<void> {
  await (await db()).delete('trips', id);
}

export async function putCollection(c: CustomCollection): Promise<void> {
  await (await db()).put('collections', c);
}

export async function removeCollection(id: string): Promise<void> {
  await (await db()).delete('collections', id);
}

export async function putSeen(record: SeenRecord): Promise<void> {
  await (await db()).put('seen', record);
}

export async function removeSeen(key: string): Promise<void> {
  await (await db()).delete('seen', key);
}

export async function putRegionScore(record: RegionScore): Promise<void> {
  await (await db()).put('regionScores', record);
}

export async function removeRegionScore(key: string): Promise<void> {
  await (await db()).delete('regionScores', key);
}

const USER_STORES = ['statuses', 'trips', 'collections', 'seen', 'regionScores'] as const;

/** Replaces all user data in one transaction (backup import). */
export async function replaceAll(data: UserData): Promise<void> {
  const d = await db();
  const tx = d.transaction([...USER_STORES], 'readwrite');
  await Promise.all(USER_STORES.map((name) => tx.objectStore(name).clear()));
  await Promise.all([
    ...data.statuses.map((s) => tx.objectStore('statuses').put(s)),
    ...data.trips.map((t) => tx.objectStore('trips').put(t)),
    ...data.collections.map((c) => tx.objectStore('collections').put(c)),
    ...data.seen.map((x) => tx.objectStore('seen').put(x)),
    ...data.regionScores.map((x) => tx.objectStore('regionScores').put(x)),
    tx.done,
  ]);
}

export async function getCache(key: string): Promise<CacheEntry | undefined> {
  return (await db()).get('cache', key);
}

export async function putCache(key: string, value: unknown, now = new Date()): Promise<void> {
  await (await db()).put('cache', { key, value, fetchedAt: now.toISOString() });
}

/** Test helper: closes the connection so the next call opens a fresh one. */
export async function closeDb(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

/** Asks the browser not to evict our data. Safe to call many times. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
