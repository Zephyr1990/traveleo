import { geoAzimuthalEqualArea, geoCentroid, geoPath } from 'd3-geo';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { flagUrl } from '../lib/countries';
import { population } from '../lib/format';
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

interface Props {
  country: Country;
  width?: number;
  height?: number;
  cities?: boolean;
  /** Distinguishes several outlines of one country on a page. */
  idPrefix?: string;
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
export function CountryOutline({ country: c, width = 360, height = 280, cities = true, idPrefix = 'o' }: Props) {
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
    const labels: Label[] = [];
    if (cities) {
      const list = [...c.cities];
      const capIdx = list.findIndex((x) => Math.abs(x.lat - c.capLat) < 0.05 && Math.abs(x.lon - c.capLon) < 0.05);
      const placed: { x0: number; x1: number; y: number }[] = [];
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
            const alt = box(other, p[1] - 2);
            if (!clash(alt)) {
              anchor = other;
              b = alt;
            } else {
              while (clash(b) && b.y < height) b = box(preferred, b.y + 30);
            }
          }
          placed.push(b);
          labels.push({ x: p[0], y: p[1], lx: b.lx, ly: b.y, anchor, name, pop: population(city.pop), capital: i === capIdx });
        });
    }
    return { d, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, labels };
  }, [world, c, width, height, cities]);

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
          <path d={drawn.d} fill="none" stroke="#0E2233" stroke-width="2" stroke-linejoin="round" />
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
        </>
      )}
    </svg>
  );
}
