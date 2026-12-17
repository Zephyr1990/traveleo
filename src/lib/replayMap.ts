import { geoMercator, type GeoProjection } from 'd3-geo';
import { WARSAW } from './countries';
import type { ReplayYear } from './replay';

/** A Mercator view that fits home and every trip, never tighter than a slice of Europe. */
export function replayProjection(years: readonly ReplayYear[], width: number, height: number, pad = 28): GeoProjection {
  const pts = [WARSAW, ...years.flatMap((y) => y.trips.map((t) => t.point))];
  let minLon = Math.min(...pts.map((p) => p.lon));
  let maxLon = Math.max(...pts.map((p) => p.lon));
  let minLat = Math.min(...pts.map((p) => p.lat));
  let maxLat = Math.max(...pts.map((p) => p.lat));
  const padLon = Math.max(6, (maxLon - minLon) * 0.15);
  const padLat = Math.max(5, (maxLat - minLat) * 0.15);
  minLon = Math.max(-180, minLon - padLon);
  maxLon = Math.min(180, maxLon + padLon);
  minLat = Math.max(-58, minLat - padLat);
  maxLat = Math.min(80, maxLat + padLat);
  const box = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'MultiPoint' as const,
      coordinates: [
        [minLon, minLat],
        [maxLon, maxLat],
        [minLon, maxLat],
        [maxLon, minLat],
      ],
    },
  };
  return geoMercator().fitExtent(
    [
      [pad, pad],
      [width - pad, height - pad],
    ],
    box,
  );
}

/** A gentle arc from a to b, bowing upward. */
export function arcPath(a: [number, number], b: [number, number]): string {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - Math.hypot(x2 - x1, y2 - y1) * 0.25;
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function arcControl(a: [number, number], b: [number, number]): [number, number] {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25];
}
