import { describe, expect, it } from 'vitest';
import { hrefs, parseHash } from '../src/lib/router';
import { plural, population, signedPercent } from '../src/lib/format';
import { monthlyMeans } from '../src/lib/climate';
import { addDays } from '../src/lib/dates';

describe('router', () => {
  it('round-trips every link', () => {
    const links = [
      hrefs.map(),
      hrefs.country('KR'),
      hrefs.details('KR'),
      hrefs.countries(),
      hrefs.passport(),
      hrefs.newTrip(),
      hrefs.newTrip('ES'),
      hrefs.trip('abc'),
      hrefs.stats(),
      hrefs.collections(),
      hrefs.collection('eu'),
      hrefs.collectionEdit('x1'),
      hrefs.collectionNew(),
      hrefs.badges(),
      hrefs.replay(),
      hrefs.discover(),
      hrefs.settings(),
    ];
    expect(links.map((l) => parseHash(l).name)).toEqual([
      'map',
      'country',
      'details',
      'countries',
      'passport',
      'trip',
      'trip',
      'trip',
      'stats',
      'collections',
      'collection',
      'collectionEdit',
      'collectionEdit',
      'badges',
      'replay',
      'discover',
      'settings',
    ]);
    expect(parseHash('#/country/kr')).toEqual({ name: 'country', iso: 'KR' });
    expect(parseHash('#/trip/new/ES')).toEqual({ name: 'trip', id: null, iso: 'ES' });
    expect(parseHash('#/country/xyz')).toEqual({ name: 'map' });
  });
});

describe('formatting', () => {
  it('uses Polish plurals', () => {
    expect([1, 2, 5, 12, 22, 25].map((n) => plural(n, ['kraj', 'kraje', 'krajów']))).toEqual(['kraj', 'kraje', 'krajów', 'krajów', 'kraje', 'krajów']);
  });

  it('formats populations and percents', () => {
    expect(population(10_349_312)).toBe('10,3 mln');
    expect(population(845_000)).toBe('845 tys.');
    expect(signedPercent(20)).toBe('+20%');
    expect(signedPercent(-35)).toBe('−35%');
  });
});

describe('climate', () => {
  it('averages daily means per month and needs every month', () => {
    const time = Array.from({ length: 12 }, (_, i) => `2020-${String(i + 1).padStart(2, '0')}-01`);
    expect(monthlyMeans(time, time.map((_, i) => i * 2 + 0.4))).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
    expect(monthlyMeans(time.slice(0, 11), time.slice(0, 11).map(() => 1))).toBeNull();
  });
});

describe('dates', () => {
  it('moves a date by whole days across months and years', () => {
    expect(addDays('2025-03-12', 7)).toBe('2025-03-19');
    expect(addDays('2024-02-25', 7)).toBe('2024-03-03');
    expect(addDays('2025-12-28', 7)).toBe('2026-01-04');
  });
});
