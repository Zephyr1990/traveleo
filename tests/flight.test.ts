import { geoDistance } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { country } from '../src/lib/countries';
import { cameraAt, flightKmTo, flightTarget, kmAt, PHASES, phaseAt, planFlight, STAMP_AT, visitNumber } from '../src/lib/flight';
import { countrySpread, loadGlobe } from '../src/lib/globe';
import { trip } from './helpers';

const KR = country('KR')!;
const close = (a: [number, number], b: [number, number]) => geoDistance(a, b) < 1e-6;

describe('flight target', () => {
  it('lands on the trip pin, else on the capital', () => {
    const pinned = flightTarget(trip('ES', '2025-03-12', 'Teneryfa', { lat: 28.29, lon: -16.63 }), country('ES')!);
    expect(pinned).toEqual({ lat: 28.29, lon: -16.63, label: 'Teneryfa' });
    const bare = flightTarget(trip('KR', '2026-04-14'), KR);
    expect(bare.lat).toBeCloseTo(KR.capLat);
    expect(bare.label).toBe(KR.capitalPl);
  });

  it('measures the flight from Warsaw', () => {
    const km = flightKmTo(flightTarget(trip('KR', '2026-04-14'), KR));
    expect(km).toBeGreaterThan(7600);
    expect(km).toBeLessThan(7900);
  });
});

describe('visit number', () => {
  it('counts visits to the same country by arrival date', () => {
    const a = trip('ES', '2025-03-12');
    const b = trip('ES', '2023-07-01');
    const c = trip('PT', '2024-01-01');
    const all = [a, b, c];
    expect(visitNumber(b, all)).toBe(1);
    expect(visitNumber(a, all)).toBe(2);
    expect(visitNumber(c, all)).toBe(1);
  });
});

describe('timeline', () => {
  it('runs start, rise, flight, landing, stamp in about five seconds', () => {
    expect(PHASES.map((p) => p.id)).toEqual(['start', 'rise', 'flight', 'landing', 'stamp']);
    expect(STAMP_AT).toBeGreaterThanOrEqual(4000);
    expect(STAMP_AT).toBeLessThanOrEqual(6000);
    expect(phaseAt(0).id).toBe('start');
    expect(phaseAt(2700)).toMatchObject({ id: 'flight', progress: 0.5 });
    expect(phaseAt(STAMP_AT + 1000)).toMatchObject({ id: 'stamp', progress: 1 });
  });

  it('starts over Warsaw, follows the route and ends over the target', () => {
    const target = flightTarget(trip('KR', '2026-04-14'), KR);
    const plan = planFlight(target, 0.05, 390, 844);
    const first = cameraAt(plan, 0);
    expect(close(first.center, plan.from)).toBe(true);
    expect(first.plane).toBeNull();
    const mid = cameraAt(plan, 2700);
    expect(mid.drawn).toBeCloseTo(0.5);
    expect(mid.plane).toBeCloseTo(0.5);
    const last = cameraAt(plan, STAMP_AT);
    expect(close(last.center, plan.to)).toBe(true);
    expect(last.drawn).toBe(1);
    expect(last.radius).toBeGreaterThan(first.radius);
  });

  it('zooms out further for long flights than for short ones', () => {
    const far = planFlight({ lat: -33.87, lon: 151.21, label: 'Sydney' }, 0.3, 390, 844);
    const near = planFlight({ lat: 50.08, lon: 14.44, label: 'Praga' }, 0.03, 390, 844);
    expect(far.fitRadius).toBeLessThan(near.fitRadius);
    expect(far.fitRadius).toBeGreaterThanOrEqual(far.base);
  });

  it('copes with a trip that ends in Warsaw', () => {
    const plan = planFlight({ lat: 52.2297, lon: 21.0122, label: 'Warszawa' }, 0.08, 390, 844);
    for (const t of [0, 1000, 2000, 4000, STAMP_AT]) {
      const cam = cameraAt(plan, t);
      expect(Number.isFinite(cam.radius)).toBe(true);
      expect(cam.center.every(Number.isFinite)).toBe(true);
    }
  });

  it('counts kilometres only while flying', () => {
    expect(kmAt(7740, 1000)).toBe(0);
    expect(kmAt(7740, 2700)).toBe(3870);
    expect(kmAt(7740, STAMP_AT)).toBe(7740);
  });
});

describe('globe data', () => {
  it('has three levels of detail, rough ones much lighter', async () => {
    const data = await loadGlobe();
    const points = (l: { land: { coordinates: number[][][][] } }) => l.land.coordinates.flat(2).length;
    expect(points(data.low)).toBeLessThan(points(data.full) * 0.2);
    expect(points(data.mid)).toBeLessThan(points(data.full) * 0.5);
    expect(data.low.shapes.some((s) => s.properties.iso === 'KR')).toBe(true);
  });

  it('sizes the landing by the country', async () => {
    const { full } = await loadGlobe();
    expect(countrySpread(full.shapes, 'RU')).toBeGreaterThan(countrySpread(full.shapes, 'KR'));
    expect(countrySpread(full.shapes, 'KR')).toBeGreaterThan(countrySpread(full.shapes, 'MT'));
  });
});
