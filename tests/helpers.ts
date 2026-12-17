import type { Trip } from '../src/lib/types';

let n = 0;

export function trip(iso: string, from: string, region = '', point?: { lat: number; lon: number }): Trip {
  n++;
  return {
    id: `t${n}`,
    iso,
    region,
    from,
    to: null,
    lat: point?.lat ?? null,
    lon: point?.lon ?? null,
    createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`,
    updatedAt: '2026-01-01T00:00:00Z',
  };
}
