import { geoPath } from 'd3-geo';
import { country, WARSAW } from './countries';
import { COUNTRY_FORMS, plural, thousands } from './format';
import type { ReplayYear } from './replay';
import { arcControl, replayProjection } from './replayMap';
import type { Shape } from './world';

export function videoSupported(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
}

function pickType(): string | undefined {
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return types.find((t) => MediaRecorder.isTypeSupported?.(t));
}

const WIDTH = 720;
const HEIGHT = 960;
const MAP_TOP = 120;
const MAP_H = 620;
const YEAR_MS = 1800;

const COLORS = { ocean: '#0E2233', land: '#2F4D66', territory: '#22394D', before: '#E8743F', added: '#F2C14E', paper: '#F3EEE3', ink: '#0E2233' };

function quadPoint(a: [number, number], c: [number, number], b: [number, number], t: number): [number, number] {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}

function drawArc(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number], progress: number) {
  const c = arcControl(a, b);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  const steps = 32;
  for (let i = 1; i <= Math.ceil(steps * progress); i++) {
    const p = quadPoint(a, c, b, Math.min(1, i / steps));
    ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
}

function pin(ctx: CanvasRenderingContext2D, [x, y]: [number, number], fill: string, r = 7) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
}

/** Renders the year-by-year replay into a video. */
export async function recordReplay(world: readonly Shape[], years: readonly ReplayYear[], onProgress?: (p: number) => void): Promise<Blob> {
  const type = pickType();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const projection = replayProjection(years, WIDTH, MAP_H, 40);
  const home = projection([WARSAW.lon, WARSAW.lat]) as [number, number];

  // One pre-rendered map per year, so each frame only adds arcs and text.
  const layers = years.map((y) => {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = MAP_H;
    const lc = layer.getContext('2d')!;
    const path = geoPath(projection, lc);
    lc.fillStyle = COLORS.ocean;
    lc.fillRect(0, 0, WIDTH, MAP_H);
    lc.lineWidth = 0.8;
    lc.strokeStyle = COLORS.ocean;
    for (const s of world) {
      const iso = s.properties.iso;
      lc.beginPath();
      path(s);
      lc.fillStyle = !iso ? COLORS.territory : y.added.has(iso) ? COLORS.added : y.before.has(iso) ? COLORS.before : COLORS.land;
      lc.fill();
      lc.stroke();
    }
    return layer;
  });

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4_000_000 } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || type || 'video/webm' }));
  });

  const total = years.length * YEAR_MS + 1200;
  function draw(elapsed: number) {
    const idx = Math.min(years.length - 1, Math.floor(elapsed / YEAR_MS));
    const y = years[idx];
    const local = Math.min(1, (elapsed - idx * YEAR_MS) / (YEAR_MS * 0.6));
    ctx.fillStyle = '#0A1A27';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = COLORS.added;
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('TRAVELEO · PODRÓŻ W CZASIE', 40, 70);
    ctx.drawImage(layers[idx], 0, MAP_TOP);
    ctx.save();
    ctx.translate(0, MAP_TOP);
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(243,238,227,.5)';
    for (const prev of years.slice(0, idx)) {
      for (const t of prev.trips) drawArc(ctx, home, projection([t.point.lon, t.point.lat]) as [number, number], 1);
    }
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COLORS.added;
    for (const t of y.trips) drawArc(ctx, home, projection([t.point.lon, t.point.lat]) as [number, number], local);
    ctx.setLineDash([]);
    for (const prev of years.slice(0, idx)) for (const t of prev.trips) pin(ctx, projection([t.point.lon, t.point.lat]) as [number, number], COLORS.paper, 6);
    if (local >= 1) for (const t of y.trips) pin(ctx, projection([t.point.lon, t.point.lat]) as [number, number], COLORS.added);
    pin(ctx, home, COLORS.paper, 8);
    ctx.restore();

    // Ticket with the year.
    const top = MAP_TOP + MAP_H + 30;
    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    if ('roundRect' in ctx) ctx.roundRect(40, top, WIDTH - 80, 150, 20);
    else (ctx as CanvasRenderingContext2D).rect(40, top, WIDTH - 80, 150);
    ctx.fill();
    ctx.fillStyle = '#B4471E';
    ctx.font = '800 76px "Big Shoulders Display", sans-serif';
    ctx.fillText(String(y.year), 66, top + 102);
    ctx.strokeStyle = '#C9BFAB';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(250, top + 18);
    ctx.lineTo(250, top + 132);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.ink;
    ctx.font = '600 26px "Instrument Sans", sans-serif';
    const places = y.trips.map((t) => country(t.trip.iso)?.name ?? t.trip.iso);
    const line = places.length ? [...new Set(places)].join(' · ') : 'Rok bez podróży';
    ctx.fillText(line.length > 34 ? `${line.slice(0, 33)}…` : line, 276, top + 66);
    ctx.fillStyle = '#4A5A68';
    ctx.font = '500 20px "IBM Plex Mono", monospace';
    ctx.fillText(`${y.total} ${plural(y.total, COUNTRY_FORMS)} · ${thousands(y.km)} km`, 276, top + 106);
    onProgress?.(Math.min(1, elapsed / total));
  }

  draw(0);
  recorder.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    function tick() {
      const elapsed = performance.now() - start;
      draw(Math.min(elapsed, years.length * YEAR_MS - 1));
      if (elapsed < total) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  return done;
}

export function videoFile(blob: Blob): File {
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  return new File([blob], `traveleo-podroz-w-czasie.${ext}`, { type: blob.type });
}
