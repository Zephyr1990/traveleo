import { describe, expect, it } from 'vitest';
import { evaluateBadges, isIslandTrip, latestBadge, nextBadge } from '../src/lib/badges';
import { trip } from './helpers';

const byId = (states: ReturnType<typeof evaluateBadges>) => Object.fromEntries(states.map((s) => [s.def.id, s]));

describe('badges', () => {
  it('has the 27 approved badges in five groups (26 + "Kraj na wylot" from the regions plan)', () => {
    const states = evaluateBadges({ trips: [], markedOnly: new Set() });
    expect(states).toHaveLength(27);
    expect(new Set(states.map((s) => s.def.group))).toEqual(new Set(['count', 'continents', 'distance', 'rhythm', 'style']));
    expect(states.every((s) => !s.done)).toBe(true);
  });

  it('dates a badge by the trip that earned it', () => {
    const b = byId(
      evaluateBadges({
        trips: [trip('PT', '2023-09-09', 'Lizbona'), trip('GR', '2023-06-20', 'Kreta'), trip('ES', '2025-03-12', 'Teneryfa', { lat: 28.29, lon: -16.63 })],
        markedOnly: new Set(),
      }),
    );
    expect(b['count-1'].done).toBe(true);
    expect(b['count-1'].earnedAt).toBe('2023-06-20');
    expect(b['continent-EU'].earnedAt).toBe('2023-06-20');
    expect(b['islands'].have).toBe(2);
    expect(b['streak'].have).toBe(1);
  });

  it('counts countries marked without trips, with no date', () => {
    const b = byId(evaluateBadges({ trips: [], markedOnly: new Set(['DE']) }));
    expect(b['count-1'].done).toBe(true);
    expect(b['count-1'].earnedAt).toBeNull();
  });

  it('tracks rhythm: streaks, trips per year, seasons and winter escapes', () => {
    const b = byId(
      evaluateBadges({
        trips: [
          trip('IT', '2023-05-01'),
          trip('IT', '2024-07-01'),
          trip('FR', '2025-10-01'),
          trip('ES', '2025-01-10', 'Teneryfa', { lat: 28.29, lon: -16.63 }),
          trip('HR', '2025-06-01'),
          trip('AT', '2025-12-01'),
        ],
        markedOnly: new Set(),
      }),
    );
    expect(b['streak'].done).toBe(true);
    expect(b['year-4'].done).toBe(true);
    expect(b['seasons'].done).toBe(true);
    expect(b['winter'].done).toBe(true);
    expect(b['return'].done).toBe(true);
  });

  it('knows the far-away badges', () => {
    const b = byId(
      evaluateBadges({
        trips: [trip('NZ', '2024-02-01', 'Auckland', { lat: -36.85, lon: 174.76 }), trip('NO', '2024-08-01', 'Tromsø', { lat: 69.65, lon: 18.96 })],
        markedOnly: new Set(),
      }),
    );
    expect(b['long-jump'].done).toBe(true);
    expect(b['equator'].done).toBe(true);
    expect(b['polar'].done).toBe(true);
    expect(b['km-10k'].done).toBe(true);
    expect(b['km-earth'].have).toBeGreaterThan(30000);
    expect(b['km-earth'].done).toBe(false);
  });

  it('finds four directions only beyond 1000 km', () => {
    const b = byId(
      evaluateBadges({
        trips: [trip('IS', '2024-01-01'), trip('JP', '2024-02-01'), trip('ZA', '2024-03-01'), trip('US', '2024-04-01'), trip('CZ', '2024-05-01')],
        markedOnly: new Set(),
      }),
    );
    expect(b['directions'].have).toBe(4);
  });

  it('counts regions within one country', () => {
    const b = byId(
      evaluateBadges({ trips: [trip('IT', '2024-01-01', 'Toskania'), trip('IT', '2024-03-01', 'Sycylia'), trip('IT', '2024-05-01', 'toskania')], markedOnly: new Set() }),
    );
    expect(b['regions'].have).toBe(2);
  });

  it('picks the latest earned and the closest next badge', () => {
    const states = evaluateBadges({ trips: [trip('IT', '2023-05-01'), trip('ES', '2024-05-01')], markedOnly: new Set() });
    expect(latestBadge(states)?.def.id).toBe('count-1');
    expect(nextBadge(states)?.done).toBe(false);
  });
});

describe('island trips', () => {
  it('recognises islands by country or by region name', () => {
    expect(isIslandTrip(trip('MT', '2024-01-01'))).toBe(true);
    expect(isIslandTrip(trip('ES', '2024-01-01', 'Teneryfa'))).toBe(true);
    expect(isIslandTrip(trip('GR', '2024-01-01', 'Kreta'))).toBe(true);
    expect(isIslandTrip(trip('HR', '2024-01-01', 'wyspa Krk'))).toBe(true);
    expect(isIslandTrip(trip('ES', '2024-01-01', 'Majorka'))).toBe(true);
  });

  it('does not mistake mainland places for islands', () => {
    expect(isIslandTrip(trip('MA', '2024-01-01', 'Rabat'))).toBe(false);
    expect(isIslandTrip(trip('PL', '2024-01-01', 'Kościelisko'))).toBe(false);
    expect(isIslandTrip(trip('IT', '2024-01-01', 'Toskania'))).toBe(false);
  });
});

describe('country known inside out', () => {
  it('needs a trip in every region of a country', async () => {
    const { evaluateBadges } = await import('../src/lib/badges');
    const { regionsOf } = await import('../src/lib/regions');
    const hr = regionsOf('HR');
    const list = hr.map((r, i) => trip('HR', `2024-0${i + 1}-01`, r.name));
    const map = Object.fromEntries(list.map((t, i) => [t.id, hr[i].key]));
    const done = evaluateBadges({ trips: list, markedOnly: new Set(), tripRegions: map }).find((b) => b.def.id === 'country-complete')!;
    expect(done.done).toBe(true);
    expect(done.earnedAt).toBe(list.at(-1)!.from);
    const partial = { ...map };
    delete partial[list[0].id];
    expect(evaluateBadges({ trips: list, markedOnly: new Set(), tripRegions: partial }).find((b) => b.def.id === 'country-complete')!.done).toBe(false);
  });
});
