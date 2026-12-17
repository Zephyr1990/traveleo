import { geoBounds, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { feature, merge, mesh } from 'topojson-client';
import { presimplify, quantile, simplify } from 'topojson-simplify';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Camera, FlightPlan, Target } from './flight';
import { countryShape, loadWorldTopology, mainland, type Shape } from './world';

/** One level of detail of the world map. */
export interface GlobeLayer {
  land: MultiPolygon;
  borders: MultiLineString;
  shapes: Shape[];
}

/** Rough shapes while the globe spins, finer ones as the camera comes down. */
export interface GlobeData {
  low: GlobeLayer;
  mid: GlobeLayer;
  full: GlobeLayer;
}

function layer(topo: Topology): GlobeLayer {
  const countries = topo.objects.countries as GeometryCollection<{ name: string }>;
  const fc = feature(topo, countries);
  return {
    land: merge(topo, countries.geometries as never),
    borders: mesh(topo, countries),
    shapes: fc.features.map((f): Shape => ({ ...(f as Feature<Polygon | MultiPolygon, { name: string }>), properties: { name: f.properties.name, iso: (f.id as string | null) ?? null } })),
  };
}

let globePromise: Promise<GlobeData> | null = null;

export function loadGlobe(): Promise<GlobeData> {
  globePromise ??= loadWorldTopology().then((topo) => {
    const pre = presimplify(topo as Topology<{ countries: GeometryCollection<{ name: string }> }>);
    return {
      low: layer(simplify(pre, quantile(pre, 0.08))),
      mid: layer(simplify(pre, quantile(pre, 0.3))),
      full: layer(topo),
    };
  });
  return globePromise;
}

/** How much of the globe the country's main territory covers, as an angle in radians. */
export function countrySpread(shapes: readonly Shape[], iso: string): number {
  const shape = countryShape(shapes, iso);
  if (!shape) return 0.05;
  const [[w, s], [e, n]] = geoBounds(mainland(shape));
  return Math.min(0.35, Math.max(0.01, geoDistance([w, s], [e, n]) / 2));
}

const COLORS = {
  glow: '94,141,179',
  seaLight: '#1C4466',
  seaDark: '#0B1C2B',
  graticule: '#2C557A',
  land: '#E9E1CF',
  border: '#C9BFAB',
  home: '#F2C14E',
  target: '#E8743F',
  targetLine: '#B4471E',
  route: '#E8743F',
  routeAhead: 'rgba(243,238,227,.55)',
  ink: '#0E2233',
  label: '#F2C14E',
  plane: '#F3EEE3',
};

const graticule = geoGraticule10();
const sphere = { type: 'Sphere' } as const;
/** The plane icon (24 x 24, nose to the upper right). */
const PLANE =
  'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z';
let planePath: Path2D | null = null;

export interface GlobeFrame {
  width: number;
  height: number;
  camera: Camera;
  plan: FlightPlan;
  target: Target;
  iso: string;
  /** Use the finest shapes (for the still frame at the end). */
  sharp?: boolean;
}

function pickLayer(data: GlobeData, f: GlobeFrame): GlobeLayer {
  const ratio = f.camera.radius / f.plan.base;
  if (f.sharp && ratio > 4) return data.full;
  if (ratio < 2.6) return data.low;
  return ratio < 14 ? data.mid : data.full;
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, side: 'left' | 'right', f: GlobeFrame) {
  ctx.font = "600 11px 'IBM Plex Mono', ui-monospace, Menlo, monospace";
  const w = ctx.measureText(text).width + 10;
  const h = 18;
  let left = side === 'left' ? x - w - 8 : x + 9;
  let top = side === 'left' ? y - h - 6 : y + 6;
  left = Math.min(Math.max(left, 6), f.width - w - 6);
  top = Math.min(Math.max(top, 6), f.height - h - 6);
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 3);
  ctx.fill();
  ctx.fillStyle = COLORS.label;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 5, top + h / 2 + 0.5);
}

/** Draws one frame of the globe, the route, the plane and both ends. */
export function drawGlobe(ctx: CanvasRenderingContext2D, data: GlobeData, f: GlobeFrame): void {
  const { width: W, height: H, camera, plan } = f;
  const r = camera.radius;
  const cx = W / 2;
  const cy = H * camera.cy;
  const layer = pickLayer(data, f);
  const projection = geoOrthographic()
    .rotate([-camera.center[0], -camera.center[1]])
    .scale(r)
    .translate([cx, cy])
    .precision(r / plan.base < 3 ? 0.7 : 0.35);
  if (r > Math.max(W, H) * 0.6)
    projection.clipExtent([
      [-8, -8],
      [W + 8, H + 8],
    ]);
  const path = geoPath(projection, ctx);
  ctx.clearRect(0, 0, W, H);

  // Atmosphere glow, sea, grid, land, borders.
  if (r < Math.max(W, H)) {
    const glow = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, r * 1.09);
    glow.addColorStop(0, `rgba(${COLORS.glow},.35)`);
    glow.addColorStop(1, `rgba(${COLORS.glow},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.09, 0, Math.PI * 2);
    ctx.fill();
  }
  const lx = cx - r * 0.24;
  const ly = cy - r * 0.36;
  const sea = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.5);
  sea.addColorStop(0, COLORS.seaLight);
  sea.addColorStop(1, COLORS.seaDark);
  ctx.beginPath();
  path(sphere);
  ctx.fillStyle = sea;
  ctx.fill();

  ctx.beginPath();
  path(graticule);
  ctx.strokeStyle = COLORS.graticule;
  ctx.lineWidth = 0.6;
  ctx.stroke();

  ctx.beginPath();
  path(layer.land);
  ctx.fillStyle = COLORS.land;
  ctx.fill();

  ctx.beginPath();
  path(layer.borders);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = r / plan.base > 6 ? 0.8 : 0.5;
  ctx.stroke();

  const home = countryShape(layer.shapes, 'PL');
  if (home && f.iso !== 'PL') {
    ctx.beginPath();
    path(home);
    ctx.fillStyle = COLORS.home;
    ctx.fill();
  }
  const dest = countryShape(layer.shapes, f.iso);
  if (dest) {
    ctx.beginPath();
    path(dest);
    ctx.fillStyle = COLORS.target;
    ctx.fill();
    ctx.strokeStyle = COLORS.targetLine;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Shade towards the edge, so the globe reads as a ball.
  const shade = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.44);
  shade.addColorStop(0.55, 'rgba(14,34,51,0)');
  shade.addColorStop(1, 'rgba(14,34,51,.55)');
  ctx.beginPath();
  path(sphere);
  ctx.fillStyle = shade;
  ctx.fill();

  // The route: a great circle, lifted off the surface in the middle like an airline map.
  const along = geoInterpolate(plan.from, plan.to);
  const lift = 0.16 * Math.min(1, plan.angle / 0.6) * Math.min(1, (plan.fitRadius / r) ** 1.5);
  const visible = (p: [number, number]) => geoDistance(p, camera.center) < Math.PI / 2 + 0.02;
  const point = (s: number): [number, number] | null => {
    const p = along(s) as [number, number];
    if (!visible(p)) return null;
    const xy = projection(p);
    if (!xy) return null;
    const k = 1 + lift * Math.sin(Math.PI * s);
    return [cx + (xy[0] - cx) * k, cy + (xy[1] - cy) * k];
  };
  const stroke = (a: number, b: number) => {
    const n = Math.max(2, Math.ceil(80 * (b - a)));
    ctx.beginPath();
    let open = false;
    for (let i = 0; i <= n; i++) {
      const xy = point(a + ((b - a) * i) / n);
      if (!xy) {
        open = false;
        continue;
      }
      if (open) ctx.lineTo(xy[0], xy[1]);
      else ctx.moveTo(xy[0], xy[1]);
      open = true;
    }
    ctx.stroke();
  };
  if (plan.angle > 0.002) {
    ctx.lineCap = 'round';
    if (camera.drawn < 1) {
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = COLORS.routeAhead;
      ctx.lineWidth = 2;
      stroke(camera.drawn, 1);
      ctx.setLineDash([]);
    }
    if (camera.drawn > 0) {
      ctx.strokeStyle = COLORS.route;
      ctx.lineWidth = 3.5;
      stroke(0, camera.drawn);
    }
  }

  // Both ends and their names.
  const ends: { p: [number, number]; text: string; side: 'left' | 'right' }[] = [
    { p: plan.from, text: 'WARSZAWA', side: 'left' },
    { p: plan.to, text: f.target.label.toLocaleUpperCase('pl').slice(0, 26), side: 'right' },
  ];
  if (plan.angle < 0.002) ends.shift();
  for (const end of ends) {
    if (!visible(end.p)) continue;
    const xy = projection(end.p);
    if (!xy || xy[0] < -20 || xy[0] > W + 20 || xy[1] < -20 || xy[1] > H + 20) continue;
    ctx.beginPath();
    ctx.arc(xy[0], xy[1], 5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
    ctx.strokeStyle = COLORS.label;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    label(ctx, end.text, xy[0], xy[1], end.side, f);
  }

  // The plane, nose along the route.
  if (camera.plane != null && plan.angle > 0.002) {
    const s = camera.plane;
    const here = point(s);
    const next = s < 0.99 ? point(s + 0.01) : point(s - 0.01);
    if (here && next) {
      const dx = s < 0.99 ? next[0] - here[0] : here[0] - next[0];
      const dy = s < 0.99 ? next[1] - here[1] : here[1] - next[1];
      planePath ??= new Path2D(PLANE);
      ctx.save();
      ctx.translate(here[0], here[1]);
      ctx.rotate(Math.atan2(dy, dx) + Math.PI / 4);
      ctx.scale(30 / 24, 30 / 24);
      ctx.translate(-12, -12);
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = COLORS.plane;
      ctx.fill(planePath);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = COLORS.targetLine;
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      ctx.stroke(planePath);
      ctx.restore();
    }
  }
}
