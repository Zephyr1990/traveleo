import { describe, expect, it } from 'vitest';
import { allCollections } from '../src/lib/collections';
import { continentRows, distanceStats, lastTrip, tripPoint, tripsByYear } from '../src/lib/stats';
import { replayYears } from '../src/lib/replay';
import { country } from '../src/lib/countries';
import { trip } from './helpers';

describe('stats', () => {
  it('uses the capital when a trip has no pin', () => {
    const p = tripPoint(trip('PT', '2024-01-01', 'gdzieś'));
    expect(p.exact).toBe(false);
    expect(p.lat).toBeCloseTo(country('PT')!.capLat);
  });

  it('counts Warsaw and back for every trip', () => {
    const s = distanceStats([trip('ES', '2025-03-12', 'Teneryfa', { lat: 28.29, lon: -16.63 })]);
    expect(s.farthest?.label).toBe('Teneryfa');
    expect(s.farthest!.km).toBeGreaterThan(3900);
    expect(s.farthest!.km).toBeLessThan(4300);
    expect(s.totalKm).toBeCloseTo(2 * s.farthest!.km);
    expect(s.laps).toBeCloseTo(s.totalKm / 40075);
  });

  it('splits countries by continent, 197 in total', () => {
    const rows = continentRows(new Set(['PL', 'MA']));
    expect(rows.reduce((a, r) => a + r.total, 0)).toBe(197);
    expect(rows.find((r) => r.id === 'EU')!.visited).toBe(1);
    expect(rows.find((r) => r.id === 'AF')!.visited).toBe(1);
  });

  it('groups trips by year, newest first', () => {
    const years = tripsByYear([trip('PT', '2023-09-09'), trip('ES', '2025-03-12'), trip('HR', '2025-07-05')]);
    expect(years.map((y) => y.year)).toEqual([2025, 2023]);
    expect(years[0].trips.map((t) => t.iso)).toEqual(['HR', 'ES']);
    expect(lastTrip([trip('PT', '2023-09-09'), trip('HR', '2025-07-05')])?.iso).toBe('HR');
  });
});

describe('collections', () => {
  it('has the approved lists with the right sizes', () => {
    const list = allCollections(new Set(['PL', 'DE', 'NO']), (c) => c.score, []);
    const by = Object.fromEntries(list.map((c) => [c.id, c]));
    expect(by.eu.all).toBe(27);
    expect(by.schengen.all).toBe(29);
    expect(by.med.all).toBe(21);
    expect(by.nordic.all).toBe(5);
    expect(by.continents.all).toBe(6);
    expect(by.eu.got).toBe(2);
    expect(by.schengen.got).toBe(3);
    expect(by.nordic.got).toBe(1);
    expect(by.continents.got).toBe(1);
  });

  it('includes the user\'s own 10s and custom lists', () => {
    const list = allCollections(new Set(), (c) => (c.iso === 'IS' ? 10 : 5), [
      { id: 'x', name: 'Bałkany', isos: ['HR', 'ME'], createdAt: '', updatedAt: '' },
    ]);
    expect(list.find((c) => c.id === 'tens')!.items).toEqual(['IS']);
    expect(list.find((c) => c.id === 'x')).toMatchObject({ custom: true, all: 2, got: 0 });
  });
});

describe('replay', () => {
  it('has one frame per year, empty years included', () => {
    const years = replayYears([trip('PT', '2021-09-09'), trip('ES', '2023-03-12'), trip('PT', '2023-07-01')], new Set(['DE']));
    expect(years.map((y) => y.year)).toEqual([2021, 2022, 2023]);
    expect([...years[0].before]).toEqual(['DE']);
    expect([...years[0].added]).toEqual(['PT']);
    expect(years[1].trips).toHaveLength(0);
    expect([...years[2].added]).toEqual(['ES']);
    expect(years[2].total).toBe(3);
  });
});
