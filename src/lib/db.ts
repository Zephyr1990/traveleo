import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CustomCollection, StatusRecord, Trip } from './types';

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
}

export const DB_NAME = 'traveleo';
export const DB_VERSION = 1;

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
    },
  });
  return dbPromise;
}

export async function loadAll(): Promise<{ statuses: StatusRecord[]; trips: Trip[]; collections: CustomCollection[] }> {
  const d = await db();
  const [statuses, trips, collections] = await Promise.all([d.getAll('statuses'), d.getAll('trips'), d.getAll('collections')]);
  return { statuses, trips, collections };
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

/** Replaces all user data in one transaction (backup import). */
export async function replaceAll(data: { statuses: StatusRecord[]; trips: Trip[]; collections: CustomCollection[] }): Promise<void> {
  const d = await db();
  const tx = d.transaction(['statuses', 'trips', 'collections'], 'readwrite');
  await Promise.all([tx.objectStore('statuses').clear(), tx.objectStore('trips').clear(), tx.objectStore('collections').clear()]);
  await Promise.all([
    ...data.statuses.map((s) => tx.objectStore('statuses').put(s)),
    ...data.trips.map((t) => tx.objectStore('trips').put(t)),
    ...data.collections.map((c) => tx.objectStore('collections').put(c)),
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
