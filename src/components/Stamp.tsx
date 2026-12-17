import { country } from '../lib/countries';
import { dayMonth } from '../lib/dates';
import type { Trip } from '../lib/types';

const INKS = ['#B4471E', '#24476B', '#3E6F4E', '#6B4A8A'];

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Each trip gets its own ink, tilt and shape, stable across renders. */
export function stampLook(seed: string): { color: string; transform: string; borderRadius: string; boxShadow: string; background: string } {
  const h = hash(seed);
  const ink = INKS[h % INKS.length];
  const rot = ((h >> 3) % 7) - 3;
  const round = ((h >> 6) & 1) === 1;
  return {
    color: ink,
    transform: `rotate(${rot === 0 ? 1.5 : rot}deg)`,
    borderRadius: round ? '22px' : '6px',
    boxShadow: `inset 0 0 0 3px var(--paper-2), inset 0 0 0 4.5px ${ink}`,
    background: 'rgba(255,253,248,.35)',
  };
}

export function dateRange(t: Pick<Trip, 'from' | 'to'>): string {
  return t.to && t.to !== t.from ? `${dayMonth(t.from)} → ${dayMonth(t.to)}` : dayMonth(t.from);
}

export function Stamp({ trip, href }: { trip: Pick<Trip, 'id' | 'iso' | 'region' | 'from' | 'to'>; href?: string }) {
  const c = country(trip.iso);
  const look = stampLook(trip.id);
  const name = c?.name ?? trip.iso;
  const body = (
    <>
      <span class="k">✈ WJAZD</span>
      <span class={`c${name.length > 16 ? ' xlong' : name.length > 8 ? ' long' : ''}`}>{name}</span>
      {trip.region && <span class="r">{trip.region}</span>}
      <span class="d">{dateRange(trip)}</span>
    </>
  );
  return href ? (
    <a class="stamp" style={look} href={href}>
      {body}
    </a>
  ) : (
    <div class="stamp" style={look}>
      {body}
    </div>
  );
}
