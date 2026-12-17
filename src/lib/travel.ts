import { EEA, WARSAW } from './countries';
import { distanceKm, flightHours } from './geo';
import type { Country } from './types';

const PL_PLUGS = new Set(['C', 'E', 'F']);

/** Polish plugs fit every socket type used there. */
export function plugsLikePoland(c: Country): boolean {
  return c.voltage >= 220 && c.plugs.every((p) => PL_PLUGS.has(p));
}

/** At least some sockets take Polish plugs. */
export function plugsPartly(c: Country): boolean {
  return c.voltage >= 220 && c.plugs.some((p) => PL_PLUGS.has(p));
}

export function likePoland(c: Country): boolean {
  return plugsLikePoland(c) && c.drive === 'R';
}

export function visaFree(c: Country): boolean {
  return c.entry.kind === 'ID' || c.entry.kind === 'ID90' || c.entry.kind === 'P' || c.entry.kind === 'ETA';
}

/** EHIC (EKUZ) works in the EEA and Switzerland, and in the UK under the UK-EU agreement. */
export const EKUZ = new Set([...EEA, 'CH', 'GB']);

export function ekuz(c: Country): boolean {
  return EKUZ.has(c.iso);
}

export function roamLikeAtHome(c: Country): boolean {
  return EEA.has(c.iso);
}

export function flightKm(c: Country): number {
  return distanceKm(WARSAW, { lat: c.capLat, lon: c.capLon });
}

export function flightTime(c: Country): number {
  return flightHours(flightKm(c));
}
