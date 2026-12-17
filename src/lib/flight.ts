import { geoDistance, geoInterpolate } from 'd3-geo';
import { WARSAW } from './countries';
import { distanceKm } from './geo';
import type { Country, Trip } from './types';

/** Where each part of the flight starts, in milliseconds. The stamp lands at STAMP_AT. */
export const PHASES = [
  { id: 'start', label: 'Start', at: 0 },
  { id: 'rise', label: 'Wznoszenie', at: 800 },
  { id: 'flight', label: 'Lot', at: 1600 },
  { id: 'landing', label: 'Lądowanie', at: 3800 },
  { id: 'stamp', label: 'Pieczątka', at: 4800 },
] as const;

export type PhaseId = (typeof PHASES)[number]['id'];

export const STAMP_AT = PHASES[4].at;

export interface Target {
  lat: number;
  lon: number;
  /** The trip's region when given, else the capital. */
  label: string;
}

/** The flight lands on the trip's pin when it has one, else on the capital. */
export function flightTarget(trip: Pick<Trip, 'region' | 'lat' | 'lon'>, c: Pick<Country, 'capLat' | 'capLon' | 'capitalPl'>): Target {
  const label = trip.region.trim() || c.capitalPl;
  if (trip.lat != null && trip.lon != null) return { lat: trip.lat, lon: trip.lon, label };
  return { lat: c.capLat, lon: c.capLon, label };
}

export function flightKmTo(target: Target): number {
  return Math.round(distanceKm(WARSAW, target));
}

/** 1 for the first trip to a country, 2 for the first return, and so on (by arrival date). */
export function visitNumber(trip: Pick<Trip, 'id' | 'iso'>, all: readonly Pick<Trip, 'id' | 'iso' | 'from' | 'createdAt'>[]): number {
  const same = all
    .filter((t) => t.iso === trip.iso)
    .sort((a, b) => a.from.localeCompare(b.from) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const i = same.findIndex((t) => t.id === trip.id);
  return i < 0 ? same.length + 1 : i + 1;
}

/** The phase at time t, and how far through it (0-1). */
export function phaseAt(t: number): { index: number; id: PhaseId; progress: number } {
  let index = 0;
  for (let i = 0; i < PHASES.length; i++) if (t >= PHASES[i].at) index = i;
  const start = PHASES[index].at;
  const end = PHASES[index + 1]?.at;
  const progress = end == null ? 1 : Math.min(1, Math.max(0, (t - start) / (end - start)));
  return { index, id: PHASES[index].id, progress };
}

export const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Zoom changes feel even when scale moves on a log scale. */
const logLerp = (a: number, b: number, u: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * u);

export interface Camera {
  /** [lon, lat] at the middle of the globe. */
  center: [number, number];
  /** Globe radius in CSS pixels. */
  radius: number;
  /** Globe centre on screen, as a fraction of the screen height. */
  cy: number;
  /** How much of the route is drawn, 0-1. */
  drawn: number;
  /** Where the plane is along the route, 0-1, or null when it is hidden. */
  plane: number | null;
}

export interface FlightPlan {
  from: [number, number];
  to: [number, number];
  /** Angular distance in radians. */
  angle: number;
  base: number;
  startRadius: number;
  fitRadius: number;
  landRadius: number;
}

/**
 * Sizes for one flight on a screen `width` x `height`. `spread` is the destination country's
 * angular radius in radians (how much of the globe it covers), so landing frames the whole country.
 */
export function planFlight(target: Target, spread: number, width: number, height: number): FlightPlan {
  const from: [number, number] = [WARSAW.lon, WARSAW.lat];
  const to: [number, number] = [target.lon, target.lat];
  const angle = geoDistance(from, to);
  const base = Math.min(width * 0.44, height * 0.3);
  // Close enough that both ends fit on screen with margin; never smaller than the whole globe.
  const fitRadius = clamp((width * 0.28) / Math.max(Math.sin(Math.min(angle, Math.PI / 2) / 2), 1e-3), base, base * 3.5);
  const startRadius = Math.max(fitRadius * 1.6, base * 2.4);
  const landRadius = clamp((width * 0.2) / Math.max(Math.sin(Math.min(spread, Math.PI / 2)), 1e-3), fitRadius * 1.3, base * 40);
  return { from, to, angle, base, startRadius, fitRadius, landRadius };
}

/** After landing the destination sits high on screen, above the stamp. */
export const LANDED_CY = 0.26;

/** Where the camera is at time t (ms). */
export function cameraAt(plan: FlightPlan, t: number): Camera {
  const along = geoInterpolate(plan.from, plan.to);
  const at = (s: number): [number, number] => (plan.angle < 1e-6 ? plan.to : (along(s) as [number, number]));
  const { id, progress } = phaseAt(t);
  const e = easeInOut(progress);
  switch (id) {
    case 'start':
      return { center: plan.from, radius: plan.startRadius, cy: 0.5, drawn: 0, plane: null };
    case 'rise':
      return { center: at(0.25 * e), radius: logLerp(plan.startRadius, plan.fitRadius, e), cy: 0.5, drawn: 0, plane: 0 };
    case 'flight':
      // The camera trails the plane, so the drawn route and what is ahead both stay in view.
      return { center: at(0.25 + 0.5 * e), radius: plan.fitRadius, cy: 0.5, drawn: e, plane: e };
    case 'landing':
      return { center: at(0.75 + 0.25 * e), radius: logLerp(plan.fitRadius, plan.landRadius, e), cy: 0.5 - (0.5 - LANDED_CY) * e, drawn: 1, plane: progress < 0.6 ? 1 : null };
    case 'stamp':
      return { center: plan.to, radius: plan.landRadius, cy: LANDED_CY, drawn: 1, plane: null };
  }
}

/** Kilometres flown at time t, for the counter. */
export function kmAt(totalKm: number, t: number): number {
  const { id, progress } = phaseAt(t);
  if (id === 'start' || id === 'rise') return 0;
  if (id === 'flight') return Math.round(totalKm * easeInOut(progress));
  return totalKm;
}
