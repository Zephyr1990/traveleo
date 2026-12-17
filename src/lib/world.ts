import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { Topology } from 'topojson-specification';
import { geoArea, geoBounds, geoCentroid, geoDistance } from 'd3-geo';

/** A map shape; `iso` is null for territories that are not one of the app's countries. */
export type Shape = Feature<Polygon | MultiPolygon, { name: string; iso: string | null }>;

let worldPromise: Promise<Shape[]> | null = null;
let topologyPromise: Promise<Topology> | null = null;

/** The raw map topology, loaded on first use (the map data is a separate download). */
export function loadWorldTopology(): Promise<Topology> {
  topologyPromise ??= import('../data/world.json').then((m) => (m.default ?? m) as unknown as Topology);
  return topologyPromise;
}

/** Country shapes, loaded on first use. */
export function loadWorld(): Promise<Shape[]> {
  worldPromise ??= loadWorldTopology().then((topo) => {
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<Polygon | MultiPolygon, { name: string }>;
    return fc.features.map((f): Shape => ({ ...f, properties: { name: f.properties.name, iso: (f.id as string | null) ?? null } }));
  });
  return worldPromise;
}

/** All shapes of one country merged into a single MultiPolygon (e.g. Cyprus with Northern Cyprus). */
export function countryShape(world: readonly Shape[], iso: string): Feature<MultiPolygon> | null {
  const parts = world.filter((s) => s.properties.iso === iso);
  if (!parts.length) return null;
  const coordinates = parts.flatMap((s) => (s.geometry.type === 'Polygon' ? [s.geometry.coordinates] : s.geometry.coordinates));
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } };
}

/** Rough gap in km between two lon/lat boxes (0 when they overlap). */
function boxGapKm(a: [[number, number], [number, number]], b: [[number, number], [number, number]]): number {
  const dLat = Math.max(0, b[0][1] - a[1][1], a[0][1] - b[1][1]);
  const midLat = ((Math.max(a[0][1], b[0][1]) + Math.min(a[1][1], b[1][1])) / 2) * (Math.PI / 180);
  const dLon = Math.max(0, b[0][0] - a[1][0], a[0][0] - b[1][0]) * Math.cos(midLat);
  return Math.hypot(dLat, dLon) * 111.2;
}

/**
 * The country's main territory for the card outline: drops far-away islands and overseas parts
 * (e.g. French Guiana for France, Alaska and Hawaii for the USA, the Canaries for Spain, Madeira
 * and the Azores for Portugal) that would shrink the outline. A part stays when it is big (a fifth
 * of the largest), or within `maxKm` of the main part's centre and reachable from the main part
 * by hops over sea of at most `hopKm` (so archipelagos like Greece or Indonesia stay whole).
 */
export function mainland(shape: Feature<MultiPolygon>, maxKm = 2500, hopKm = 700): Feature<MultiPolygon> {
  const polys = shape.geometry.coordinates.map((coords) => {
    const f: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: coords } };
    return { coords, area: geoArea(f), centroid: geoCentroid(f), box: geoBounds(f) };
  });
  const main = polys.reduce((a, b) => (b.area > a.area ? b : a));
  const maxRad = maxKm / 6371;
  const kept = new Set(polys.filter((p) => p === main || p.area >= main.area * 0.2));
  const near = polys.filter((p) => !kept.has(p) && geoDistance(p.centroid, main.centroid) <= maxRad);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of near) {
      if (kept.has(p)) continue;
      if ([...kept].some((k) => boxGapKm(k.box, p.box) <= hopKm)) {
        kept.add(p);
        grew = true;
      }
    }
  }
  return { ...shape, geometry: { type: 'MultiPolygon', coordinates: polys.filter((p) => kept.has(p)).map((p) => p.coords) } };
}
