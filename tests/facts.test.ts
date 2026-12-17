import { describe, expect, it } from 'vitest';
import { country } from '../src/lib/countries';
import { buildFacts, formatRate, monthLook, timeDifference } from '../src/lib/facts';
import { defaultFilters, findDestinations } from '../src/lib/finder';
import { likePoland, visaFree } from '../src/lib/travel';

const now = new Date('2026-12-17T12:00:00Z');

describe('facts', () => {
  it('gives all facts except the month grid, numbered 1-16', () => {
    const facts = buildFacts(country('KR')!, { rate: { pln: 0.0027, date: '16.12.2026', source: 'NBP' }, now });
    expect(facts.map((f) => f.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16]);
    const f = Object.fromEntries(facts.map((x) => [x.n, x]));
    expect(f[2].value).toBe('Prawostronny');
    expect(f[3].note).toContain('1 zł ≈ 370 KRW');
    expect(f[8].value).toContain('K-ETA');
    expect(f[9].level).toBe('todo');
    expect(f[10].value).toBe('EKUZ nie działa');
    expect(f[13].value).toBe('+8 h zimą');
    expect(f[13].note).toBe('+7 h latem');
  });

  it('shows EU countries as like Poland', () => {
    const f = Object.fromEntries(buildFacts(country('ES')!, { rate: null, now }).map((x) => [x.n, x]));
    expect(f[1].level).toBe('ok');
    expect(f[7].value).toBe('112');
    expect(f[8].value).toBe('Dowód osobisty');
    expect(f[9].level).toBe('ok');
    expect(f[10].value).toBe('EKUZ działa');
  });

  it('warns about left-hand traffic and foreign plugs', () => {
    const f = Object.fromEntries(buildFacts(country('GB')!, { rate: null, now }).map((x) => [x.n, x]));
    expect(f[1].level).toBe('todo');
    expect(f[2].value).toBe('Lewostronny');
    expect(f[13].value).toBe('−1 h');
  });

  it('formats rates both ways', () => {
    expect(formatRate('EUR', 4.2134)).toBe('1 EUR = 4,21 zł');
    expect(formatRate('JPY', 0.0241)).toBe('1 zł ≈ 41 JPY');
    expect(formatRate('KRW', 0.0027)).toBe('1 zł ≈ 370 KRW');
  });

  it('computes time differences with daylight saving', () => {
    expect(timeDifference('Europe/Lisbon', 2026)).toEqual({ winter: -60, summer: -60 });
    expect(timeDifference('Asia/Seoul', 2026)).toEqual({ winter: 480, summer: 420 });
    expect(timeDifference('Australia/Sydney', 2026)).toEqual({ winter: 600, summer: 480 });
  });

  it('marks best months', () => {
    const c = country('KR')!;
    const look = monthLook(c, c.temps);
    expect(look[3]).toBe('best');
    expect(look[0]).toBe('meh');
  });
});

describe('destination finder', () => {
  const score = (c: { score: number }) => c.score;

  it('sorts by score, then by flight time', () => {
    const r = findDestinations({ ...defaultFilters(now), month: 0, min: 9 }, score, new Set());
    expect(r.length).toBeGreaterThan(5);
    for (let i = 1; i < r.length; i++) {
      expect(r[i - 1].score > r[i].score || (r[i - 1].score === r[i].score && r[i - 1].hours <= r[i].hours)).toBe(true);
    }
    expect(r.some((x) => x.country.iso === 'PL')).toBe(false);
  });

  it('applies every filter', () => {
    const f = defaultFilters(now);
    const r = findDestinations(
      { min: 8, month: 7, flight: 4, toggles: { visaFree: true, likePl: true, ekuz: true, warm: true, unvisited: true } },
      score,
      new Set(['HR']),
    );
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) {
      expect(x.score).toBeGreaterThanOrEqual(8);
      expect(x.country.best).toContain(7);
      expect(x.hours).toBeLessThanOrEqual(4);
      expect(visaFree(x.country)).toBe(true);
      expect(likePoland(x.country)).toBe(true);
      expect(x.country.temps[6]).toBeGreaterThanOrEqual(20);
      expect(x.country.iso).not.toBe('HR');
    }
    expect(f.toggles.unvisited).toBe(true);
  });

  it('lets the user\'s score win', () => {
    const r = findDestinations({ ...defaultFilters(now), month: 0, min: 10 }, (c) => (c.iso === 'MA' ? 10 : 1), new Set());
    expect(r.map((x) => x.country.iso)).toEqual(['MA']);
  });
});
