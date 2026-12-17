import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDb } from '../src/lib/db';
import {
  deleteTrip,
  loadStore,
  markedOnly,
  regionScoreOf,
  regionScores,
  saveCollection,
  saveTrip,
  seen,
  setRegionScore,
  setScore,
  setStatus,
  statusOf,
  toggleSeen,
  trips,
  visited,
  wished,
} from '../src/lib/store';
import { computeTripRegions } from '../src/lib/tripRegions';

beforeEach(async () => {
  await closeDb();
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('traveleo');
    req.onsuccess = req.onerror = () => resolve(null);
  });
  await loadStore();
});

describe('store', () => {
  it('marks a country visited when a trip is saved, and keeps it after reload', async () => {
    const t = await saveTrip({ iso: 'ES', region: ' Teneryfa ', from: '2025-03-12', to: '2025-03-19', lat: 28.3, lon: -16.6 });
    expect(t.region).toBe('Teneryfa');
    expect(visited.value.has('ES')).toBe(true);
    await closeDb();
    await loadStore();
    expect(trips.value).toHaveLength(1);
    expect(statusOf('ES')).toBe('visited');
    await deleteTrip(t.id);
    expect(visited.value.has('ES')).toBe(false);
  });

  it('keeps wish, visited marks and own scores apart', async () => {
    await setStatus('KR', 'wish');
    await setStatus('DE', 'visited');
    await setScore('MA', 6);
    expect(wished.value.has('KR')).toBe(true);
    expect(markedOnly.value.has('DE')).toBe(true);
    await saveTrip({ iso: 'DE', region: '', from: '2024-01-01', to: null, lat: null, lon: null });
    expect(markedOnly.value.has('DE')).toBe(false);
    await closeDb();
    await loadStore();
    expect(wished.value.has('KR')).toBe(true);
  });

  it('saves custom collections without unknown codes', async () => {
    const c = await saveCollection({ name: ' Bałkany ', isos: ['HR', 'ME', 'HR', 'ZZ'] });
    expect(c.name).toBe('Bałkany');
    expect(c.isos).toEqual(['HR', 'ME']);
  });

  it('remembers seen attractions and own region scores', async () => {
    await toggleSeen('ES/alhambra');
    await setRegionScore('ES/kanary', 9);
    await closeDb();
    await loadStore();
    expect(seen.value['ES/alhambra']).toBeTruthy();
    expect(regionScoreOf({ key: 'ES/kanary', score: 10 })).toBe(9);
    await toggleSeen('ES/alhambra');
    await setRegionScore('ES/kanary', null);
    await closeDb();
    await loadStore();
    expect(seen.value['ES/alhambra']).toBeUndefined();
    expect(regionScores.value['ES/kanary']).toBeUndefined();
  });

  it('upgrades a version 1 database without losing trips', async () => {
    await closeDb();
    await new Promise((resolve) => {
      const del = indexedDB.deleteDatabase('traveleo');
      del.onsuccess = del.onerror = () => resolve(null);
    });
    await new Promise<void>((resolve) => {
      const req = indexedDB.open('traveleo', 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore('statuses', { keyPath: 'iso' });
        d.createObjectStore('trips', { keyPath: 'id' }).createIndex('by-iso', 'iso');
        d.createObjectStore('collections', { keyPath: 'id' });
        d.createObjectStore('cache', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const tx = req.result.transaction('trips', 'readwrite');
        tx.objectStore('trips').put({ id: 'old', iso: 'PT', region: 'Lizbona', from: '2023-09-09', to: null, lat: null, lon: null, createdAt: '', updatedAt: '' });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
      };
    });
    await loadStore();
    expect(trips.value.map((t) => t.id)).toEqual(['old']);
    await toggleSeen('PT/palac-pena');
    expect(seen.value['PT/palac-pena']).toBeTruthy();
  });
});

describe('regions of trips', () => {
  it('finds the region from the text or the map point', async () => {
    const list = [
      { ...(await saveTrip({ iso: 'ES', region: 'Teneryfa', from: '2025-03-12', to: null, lat: null, lon: null })) },
      { ...(await saveTrip({ iso: 'ES', region: 'Costa Adeje', from: '2025-04-12', to: null, lat: 28.08, lon: -16.73 })) },
      { ...(await saveTrip({ iso: 'US', region: 'Chicago', from: '2025-05-12', to: null, lat: 41.88, lon: -87.63 })) },
      { ...(await saveTrip({ iso: 'PL', region: 'Kraków', from: '2025-06-12', to: null, lat: 50.06, lon: 19.94 })) },
      { ...(await saveTrip({ iso: 'MT', region: 'Valletta', from: '2025-07-12', to: null, lat: 35.9, lon: 14.51 })) },
    ];
    const map = await computeTripRegions(list);
    expect(map[list[0].id]).toBe('ES/kanary');
    expect(map[list[1].id]).toBe('ES/kanary');
    expect(map[list[2].id]).toBeUndefined();
    expect(map[list[3].id]).toBe('PL/krakow');
    expect(map[list[4].id]).toBeUndefined(); // Malta has no regions
  });
});
