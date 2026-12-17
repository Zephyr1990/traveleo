import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDb } from '../src/lib/db';
import { deleteTrip, loadStore, markedOnly, saveCollection, saveTrip, setScore, setStatus, statusOf, trips, visited, wished } from '../src/lib/store';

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
});
