import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_COUNT, country, searchCountries } from '../src/lib/countries';
import { CuratedError, parseCurated, parseEntry, parseMonths } from '../src/lib/curated';

describe('country data', () => {
  it('has all 197 countries with curated facts', () => {
    expect(COUNTRY_COUNT).toBe(197);
    for (const c of COUNTRIES) {
      expect(c.temps, c.iso).toHaveLength(12);
      expect(c.best.length, c.iso).toBeGreaterThan(0);
      expect(c.dishes.length, c.iso).toBeGreaterThanOrEqual(2);
      expect(c.cities.length, c.iso).toBeGreaterThan(0);
      expect(c.score, c.iso).toBeGreaterThanOrEqual(1);
      expect(c.score, c.iso).toBeLessThanOrEqual(10);
    }
  });

  it('keeps the calibration points', () => {
    expect(country('KR')!.score).toBe(10);
    expect(country('ES')!.score).toBe(10);
    expect(country('MA')!.score).toBeGreaterThanOrEqual(3);
    expect(country('MA')!.score).toBeLessThanOrEqual(4);
    expect(country('RW')!.score).toBeGreaterThanOrEqual(3);
    expect(country('RW')!.score).toBeLessThanOrEqual(4);
  });

  it('finds countries without Polish letters', () => {
    expect(searchCountries('slowenia').map((c) => c.iso)).toContain('SI');
    expect(searchCountries('korea').map((c) => c.iso)).toEqual(expect.arrayContaining(['KR', 'KP']));
    expect(searchCountries('Seul').map((c) => c.iso)).toEqual(['KR']);
  });
});

describe('curated parser', () => {
  it('parses month ranges, also across the new year', () => {
    expect(parseMonths('4-6,9-10')).toEqual([4, 5, 6, 9, 10]);
    expect(parseMonths('11-3')).toEqual([1, 2, 3, 11, 12]);
    expect(parseMonths('7')).toEqual([7]);
    expect(() => parseMonths('13')).toThrow(CuratedError);
  });

  it('parses entry rules', () => {
    expect(parseEntry('ID')).toEqual({ kind: 'ID' });
    expect(parseEntry('ETA90')).toEqual({ kind: 'ETA', days: 90 });
    expect(parseEntry('VOA30')).toEqual({ kind: 'VOA', days: 30 });
    expect(() => parseEntry('X')).toThrow(CuratedError);
  });

  it('reports the bad line', () => {
    expect(() => parseCurated('# header\nXX|a|11|0|R|C|230|0|1|1|ID|1|1,1,1,1,1,1,1,1,1,1,1,1||a;b|c')).toThrow(/line 2: bad score/);
    const ok = 'XX|Stolica|7|+10|L|G|230|2|3|1|P90|11-2|1,2,3,4,5,6,7,8,9,10,11,12|AM|A;B|Powód';
    expect(parseCurated(ok).get('XX')).toMatchObject({ score: 7, cost: 10, drive: 'L', plugs: ['G'], vax: ['A', 'M'], best: [1, 2, 11, 12] });
    expect(() => parseCurated(`${ok}\n${ok}`)).toThrow(/duplicate/);
  });
});
