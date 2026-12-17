import { geoAzimuthalEqualArea, geoCentroid, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { useMemo } from 'preact/hooks';
import { flagUrl } from '../lib/countries';
import type { RegionShape } from '../lib/regions';
import type { Country } from '../lib/types';
import { countryShape, mainland } from '../lib/world';
import { spreadMarkers, useWorld } from './CountryOutline';

export interface Pin {
  n: number;
  lat: number;
  lon: number;
  /** Seen attraction or the start of a route: drawn in terracotta. */
  hot: boolean;
  label: string;
}

interface OutlineProps {
  country: Country;
  shape: RegionShape;
  name: string;
  pins: readonly Pin[];
  /** Connect the pins in order (a trip route). */
  route?: boolean;
  width?: number;
  height?: number;
}

/** A region's outline with the country's flag inside, and numbered pins for attractions or route stops. */
export function RegionOutline({ country: c, shape, name, pins, route = false, width = 350, height = 220 }: OutlineProps) {
  const drawn = useMemo(() => {
    const [lon, lat] = geoCentroid(shape);
    const pad = 16;
    const projection = geoAzimuthalEqualArea()
      .rotate([-lon, -lat])
      .fitExtent(
        [
          [pad, pad],
          [width - pad, height - pad],
        ],
        shape,
      );
    const path = geoPath(projection);
    const [[x0, y0], [x1, y1]] = path.bounds(shape);
    const points = pins
      .map((p) => {
        const xy = projection([p.lon, p.lat]);
        return xy ? { ...p, x: xy[0], y: xy[1] } : null;
      })
      .filter((p): p is Pin & { x: number; y: number } => !!p && p.x > 0 && p.x < width && p.y > 0 && p.y < height);
    const line = route && points.length > 1 ? points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('') : '';
    // Stops of a route stay where they are (the line goes through them); attraction pins may shift a little.
    const placed = route ? points.map((p) => ({ ...p })) : spreadMarkers(points.map((p) => ({ ...p })), 24);
    return { d: path(shape) ?? '', box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, line, placed };
  }, [shape, pins, route, width, height]);

  const clip = `region-clip-${shape.properties.id}`;
  const fade = `region-fade-${shape.properties.id}`;
  return (
    <svg class="outline-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Obrys: ${name}`}>
      <defs>
        <clipPath id={clip}>
          <path d={drawn.d} />
        </clipPath>
        <linearGradient id={fade} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stop-color="#F3EEE3" stop-opacity="0.05" />
          <stop offset="0.55" stop-color="#F3EEE3" stop-opacity="0.3" />
          <stop offset="1" stop-color="#F3EEE3" stop-opacity="0.85" />
        </linearGradient>
      </defs>
      <g clip-path={`url(#${clip})`}>
        <rect x={drawn.box.x} y={drawn.box.y} width={drawn.box.w} height={drawn.box.h} fill="#F3EEE3" />
        <image href={flagUrl(c.iso)} x={drawn.box.x} y={drawn.box.y} width={drawn.box.w} height={drawn.box.h} preserveAspectRatio="xMidYMid slice" />
        <rect x={drawn.box.x} y={drawn.box.y} width={drawn.box.w} height={drawn.box.h} fill={`url(#${fade})`} />
      </g>
      <path d={drawn.d} fill="none" stroke="#0E2233" stroke-width="2" stroke-linejoin="round" />
      {drawn.line && <path d={drawn.line} fill="none" stroke="#B4471E" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round" />}
      {drawn.placed.map((p) => (
        <g key={p.n} class="pin">
          <title>{p.label}</title>
          <circle cx={p.x} cy={p.y} r="11" fill={p.hot ? '#B4471E' : '#0E2233'} stroke="#F3EEE3" stroke-width="2" />
          <text x={p.x} y={p.y + 4} text-anchor="middle" fill="#F3EEE3">
            {p.n}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A small map of the country with one region highlighted ("where in Spain"). */
export function RegionLocator({ country: c, shape, width = 96, height = 72 }: { country: Country; shape: RegionShape; width?: number; height?: number }) {
  const world = useWorld();
  const drawn = useMemo(() => {
    if (!world) return null;
    const whole = countryShape(world, c.iso);
    if (!whole) return null;
    const main = mainland(whole);
    const both: FeatureCollection<Geometry> = { type: 'FeatureCollection', features: [main as Feature<Geometry>, shape as Feature<Geometry>] };
    const [lon, lat] = geoCentroid(main);
    const projection = geoAzimuthalEqualArea()
      .rotate([-lon, -lat])
      .fitExtent(
        [
          [3, 3],
          [width - 3, height - 3],
        ],
        both,
      );
    const path = geoPath(projection);
    return { country: path(main) ?? '', region: path(shape) ?? '' };
  }, [world, c, shape, width, height]);
  return (
    <svg class="locator-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {drawn && (
        <>
          <path d={drawn.country} fill="#E6DDCB" stroke="#0E2233" stroke-width="1" stroke-linejoin="round" />
          <path d={drawn.region} fill="#B4471E" stroke="#B4471E" stroke-width="1.5" stroke-linejoin="round" />
        </>
      )}
    </svg>
  );
}
