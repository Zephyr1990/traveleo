import { geoAzimuthalEqualArea, geoCentroid, geoPath } from 'd3-geo';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { flagUrl } from '../lib/countries';
import { population } from '../lib/format';
import { labelPoint, type Region, type RegionMap } from '../lib/regions';
import { hrefs } from '../lib/router';
import type { Country } from '../lib/types';
import { countryShape, loadWorld, mainland, type Shape } from '../lib/world';

export function useWorld(): Shape[] | null {
  const [world, setWorld] = useState<Shape[] | null>(null);
  useEffect(() => {
    let live = true;
    loadWorld()
      .then((w) => live && setWorld(w))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return world;
}

/** Regions drawn on the outline: borders between them and a numbered marker each. */
export interface RegionOverlay {
  map: RegionMap;
  regions: readonly Region[];
  /** Keys of regions with a trip. */
  visited: ReadonlySet<string>;
}

interface Props {
  country: Country;
  width?: number;
  height?: number;
  cities?: boolean;
  /** Distinguishes several outlines of one country on a page. */
  idPrefix?: string;
  regions?: RegionOverlay | null;
}

interface Marker {
  x: number;
  y: number;
  region: Region;
}

interface Inset {
  x: number;
  y: number;
  w: number;
  h: number;
  d: string;
  box: { x: number; y: number; w: number; h: number };
  region: Region;
}

const MARKER_R = 12;

/** The free spot for an inset along the card's edges that covers the fewest outline points and markers. */
function pickSlot(
  width: number,
  height: number,
  w: number,
  h: number,
  outline: readonly [number, number][],
  markers: readonly { x: number; y: number }[],
  taken: readonly { x: number; y: number }[],
): { x: number; y: number } {
  const slots: { x: number; y: number }[] = [];
  for (let x = 4; x + w <= width - 4; x += w + 6) slots.push({ x, y: height - h - 2 }, { x, y: 2 });
  for (let y = h + 8; y + h <= height - h - 6; y += h + 6) slots.push({ x: 4, y }, { x: width - w - 4, y });
  let best = slots[0];
  let bestCost = Infinity;
  for (const s of slots) {
    if (taken.some((t) => Math.abs(t.x - s.x) < w && Math.abs(t.y - s.y) < h)) continue;
    const inside = (q: { x: number; y: number }, pad: number) => q.x > s.x - pad && q.x < s.x + w + pad && q.y > s.y - pad && q.y < s.y + h + pad;
    const cost = outline.filter(([x, y]) => inside({ x, y }, 4)).length + 100 * markers.filter((m) => inside(m, MARKER_R)).length;
    if (cost < bestCost) [best, bestCost] = [s, cost];
  }
  return best;
}

/** Pushes overlapping markers apart so each number stays tappable. */
export function spreadMarkers<T extends { x: number; y: number }>(list: T[], gap = MARKER_R * 2 + 2): T[] {
  for (let step = 0; step < 30; step++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= gap) continue;
        const ux = dist > 0.01 ? dx / dist : 1;
        const uy = dist > 0.01 ? dy / dist : 0;
        const push = (gap - dist) / 2;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return list;
}

interface Label {
  x: number;
  y: number;
  lx: number;
  ly: number;
  anchor: 'start' | 'end';
  name: string;
  pop: string;
  capital: boolean;
}

/** The country's outline with its flag inside, fading out toward the bottom, and its biggest cities. */
export function CountryOutline({ country: c, width = 360, height = 280, cities = true, idPrefix = 'o', regions = null }: Props) {
  const world = useWorld();
  const drawn = useMemo(() => {
    if (!world) return null;
    const shape = countryShape(world, c.iso);
    if (!shape) return 'none' as const;
    const main = mainland(shape);
    const [lon, lat] = geoCentroid(main);
    const pad = cities ? 34 : 4;
    const projection = geoAzimuthalEqualArea()
      .rotate([-lon, -lat])
      .fitExtent(
        [
          [pad, pad / 2],
          [width - pad, height - pad / 2],
        ],
        main,
      );
    const path = geoPath(projection);
    const d = path(main) ?? '';
    const [[x0, y0], [x1, y1]] = path.bounds(main);

    // Regions: a marker on the outline, or a small inset for parts far away (e.g. the Canaries).
    const markers: Marker[] = [];
    const far: { region: Region; shape: RegionMap['shapes'][number] }[] = [];
    let borders = '';
    if (regions) {
      borders = path(regions.map.borders) ?? '';
      for (const r of regions.regions) {
        const shape = regions.map.shapes.find((x) => x.properties.id === r.id);
        if (!shape) continue;
        const p = projection(labelPoint(shape));
        if (p && p[0] >= MARKER_R && p[0] <= width - MARKER_R && p[1] >= MARKER_R && p[1] <= height - MARKER_R) {
          markers.push({ x: p[0], y: p[1], region: r });
        } else {
          far.push({ region: r, shape });
        }
      }
      spreadMarkers(markers);
    }
    // Insets go where the outline leaves empty space: the slot covering the fewest outline points.
    const outlinePoints: [number, number][] = [];
    if (far.length) {
      for (const poly of main.geometry.coordinates)
        for (const ring of poly)
          for (let k = 0; k < ring.length; k += 2) {
            const q = projection(ring[k] as [number, number]);
            if (q) outlinePoints.push(q);
          }
    }
    const taken: { x: number; y: number }[] = [];
    const insets: Inset[] = far.slice(0, 3).map(({ region: r, shape }) => {
      const w = 92;
      const h = 64;
      const slot = pickSlot(width, height, w, h, outlinePoints, markers, taken);
      taken.push(slot);
      const { x, y } = slot;
      const [lon0, lat0] = geoCentroid(shape);
      const pr = geoAzimuthalEqualArea()
        .rotate([-lon0, -lat0])
        .fitExtent(
          [
            [x + 8, y + 8],
            [x + w - 22, y + h - 8],
          ],
          shape,
        );
      const p2 = geoPath(pr);
      const [[bx0, by0], [bx1, by1]] = p2.bounds(shape);
      return { x, y, w, h, d: p2(shape) ?? '', box: { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 }, region: r };
    });

    const labels: Label[] = [];
    if (cities) {
      const list = [...c.cities];
      const capIdx = list.findIndex((x) => Math.abs(x.lat - c.capLat) < 0.05 && Math.abs(x.lon - c.capLon) < 0.05);
      // Region markers and insets are obstacles for city names.
      const placed: { x0: number; x1: number; y: number }[] = [
        ...markers.map((m) => ({ x0: m.x - MARKER_R, x1: m.x + MARKER_R, y: m.y + 4 })),
        ...insets.flatMap((b) => [0, 30, 60].map((dy) => ({ x0: b.x, x1: b.x + b.w, y: b.y + dy }))),
      ];
      const labelWidth = (text: string) => text.length * 8 + 4;
      list
        .map((city, i) => ({ city, i, p: projection([city.lon, city.lat]) }))
        .filter((x): x is typeof x & { p: [number, number] } => !!x.p && x.p[0] > -20 && x.p[0] < width + 20)
        .sort((a, b) => (a.i === capIdx ? -1 : b.i === capIdx ? 1 : a.p[1] - b.p[1]))
        .forEach(({ city, i, p }) => {
          const name = (i === capIdx ? `${c.capitalPl} ★` : city.name).toUpperCase();
          const w = labelWidth(name);
          const box = (anchor: 'start' | 'end', ly: number) => {
            const lx = anchor === 'start' ? p[0] + 10 : p[0] - 10;
            return { lx, x0: anchor === 'start' ? lx : lx - w, x1: anchor === 'start' ? lx + w : lx, y: ly };
          };
          const clash = (b: { x0: number; x1: number; y: number }) =>
            placed.some((q) => Math.abs(q.y - b.y) < 30 && b.x0 < q.x1 && q.x0 < b.x1) || b.x0 < 0 || b.x1 > width;
          const preferred: 'start' | 'end' = p[0] < width * 0.6 ? 'start' : 'end';
          const other: 'start' | 'end' = preferred === 'start' ? 'end' : 'start';
          let anchor = preferred;
          let b = box(preferred, p[1] - 2);
          if (clash(b)) {
            // Try both sides, a line up or down, before pushing the name further away.
            const tries = [0, -30, 30, -60, 60].flatMap((dy) => [preferred, other].map((a) => ({ a, b: box(a, p[1] - 2 + dy) })));
            const free = tries.find((t) => !clash(t.b) && t.b.y >= 12 && t.b.y <= height - 4);
            if (free) {
              anchor = free.a;
              b = free.b;
            } else if (regions) {
              return; // With region markers, a city name that does not fit is left out.
            } else {
              while (clash(b) && b.y < height) b = box(preferred, b.y + 30);
            }
          }
          placed.push(b);
          labels.push({ x: p[0], y: p[1], lx: b.lx, ly: b.y, anchor, name, pop: population(city.pop), capital: i === capIdx });
        });
    }
    return { d, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, labels, borders, markers, insets };
  }, [world, c, width, height, cities, regions]);

  const clip = `${idPrefix}-clip-${c.iso}`;
  const fade = `${idPrefix}-fade-${c.iso}`;
  return (
    <svg class="outline-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Obrys kraju ${c.name} z flagą`}>
      {drawn === 'none' && (
        <image
          href={flagUrl(c.iso)}
          x={width / 2 - 90}
          y={height / 2 - 68}
          width={180}
          height={135}
          preserveAspectRatio="xMidYMid meet"
        />
      )}
      {drawn && drawn !== 'none' && (
        <>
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
            <image
              href={flagUrl(c.iso)}
              x={drawn.box.x}
              y={drawn.box.y}
              width={drawn.box.w}
              height={drawn.box.h}
              preserveAspectRatio="xMidYMid slice"
            />
            <rect x={drawn.box.x} y={drawn.box.y} width={drawn.box.w} height={drawn.box.h} fill={`url(#${fade})`} />
          </g>
          {drawn.borders && (
            <path class="region-borders" d={drawn.borders} fill="none" stroke="#0E2233" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.7" />
          )}
          <path d={drawn.d} fill="none" stroke="#0E2233" stroke-width="2" stroke-linejoin="round" />
          {drawn.insets.map((b) => {
            const id = `${clip}-inset-${b.region.id}`;
            return (
              <g key={b.region.key}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="8" fill="#F3EEE3" stroke="#B9AF9C" stroke-width="1" />
                <clipPath id={id}>
                  <path d={b.d} />
                </clipPath>
                <g clip-path={`url(#${id})`}>
                  <image href={flagUrl(c.iso)} x={b.box.x} y={b.box.y} width={b.box.w} height={b.box.h} preserveAspectRatio="xMidYMid slice" />
                  <rect x={b.box.x} y={b.box.y} width={b.box.w} height={b.box.h} fill={`url(#${fade})`} />
                </g>
                <path d={b.d} fill="none" stroke="#0E2233" stroke-width="1.2" stroke-linejoin="round" />
              </g>
            );
          })}
          {drawn.labels.map((l) => (
            <g key={l.name}>
              <circle cx={l.x} cy={l.y} r={l.capital ? 5 : 4} fill={l.capital ? '#B4471E' : '#0E2233'} stroke="#F3EEE3" stroke-width="2" />
              <text class="city-name" x={l.lx} y={l.ly} text-anchor={l.anchor}>
                {l.name}
              </text>
              <text class="city-pop" x={l.lx} y={l.ly + 14} text-anchor={l.anchor}>
                {l.pop}
              </text>
            </g>
          ))}
          {regions &&
            [...drawn.markers, ...drawn.insets.map((b) => ({ x: b.x + b.w - 12, y: b.y + 12, region: b.region }))].map((m) => (
              <RegionMarker key={m.region.key} x={m.x} y={m.y} region={m.region} visited={regions.visited.has(m.region.key)} />
            ))}
        </>
      )}
    </svg>
  );
}

function RegionMarker({ x, y, region: r, visited }: { x: number; y: number; region: Region; visited: boolean }) {
  return (
    <a class="region-marker" href={hrefs.region(r.iso, r.id)} aria-label={`${r.area ? 'Obszar' : 'Region'} ${r.n}: ${r.name}${visited ? ', odwiedzony' : ''}`}>
      <circle cx={x} cy={y} r={MARKER_R + 6} fill="transparent" />
      <circle cx={x} cy={y} r={MARKER_R} fill={visited ? '#B4471E' : '#FFFDF8'} stroke={visited ? '#F3EEE3' : '#0E2233'} stroke-width="2" />
      <text x={x} y={y + 4} text-anchor="middle" fill={visited ? '#F3EEE3' : '#0E2233'}>
        {r.n}
      </text>
    </a>
  );
}
