import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { Topology } from 'topojson-specification';
import { geoArea, geoCentroid, geoDistance } from 'd3-geo';

/** A map shape; `iso` is null for territories that are not one of the app's countries. */
export type Shape = Feature<Polygon | MultiPolygon, { name: string; iso: string | null }>;

let worldPromise: Promise<Shape[]> | null = null;

/** Country shapes, loaded on first use (the map data is a separate download). */
export function loadWorld(): Promise<Shape[]> {
  worldPromise ??= import('../data/world.json').then((m) => {
    const topo = (m.default ?? m) as unknown as Topology;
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

/**
 * The country's main territory for the card outline: drops far-away islands and overseas parts
 * (e.g. French Guiana for France, Alaska and Hawaii for the USA) that would shrink the outline.
 */
export function mainland(shape: Feature<MultiPolygon>, maxKm = 2500): Feature<MultiPolygon> {
  const polys = shape.geometry.coordinates.map((coords) => {
    const f: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: coords } };
    return { coords, area: geoArea(f), centroid: geoCentroid(f) };
  });
  const main = polys.reduce((a, b) => (b.area > a.area ? b : a));
  const maxRad = maxKm / 6371;
  const kept = polys.filter((p) => p === main || p.area >= main.area * 0.2 || geoDistance(p.centroid, main.centroid) <= maxRad);
  return { ...shape, geometry: { type: 'MultiPolygon', coordinates: kept.map((p) => p.coords) } };
}
