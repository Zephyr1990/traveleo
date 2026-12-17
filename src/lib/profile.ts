import { computed, effect, signal } from '@preact/signals';
import mixText from '../data/curated/mix.txt?raw';
import { COUNTRIES, country, EEA } from './countries';
import { ATTRACTION_TYPES, loadPlaces, type AttractionType } from './places';
import { region as regionByKey } from './regions';
import { regionScores, seen, statuses, trips, wished } from './store';
import { flightTime, visaFree } from './travel';
import type { Country } from './types';

/*
 * Traveler profile: learns from the user's own scores how they differ from Claude's, and moves
 * Claude's score for countries they have not scored by at most ±2. A ridge regression (linear
 * model with a strong brake) on standardised country traits, trusted only near countries the
 * user has scored; the user's own score always wins.
 */

/** The profile starts working from this many own scores (countries and regions). */
export const MIN_RATINGS = 5;
/** Largest change to Claude's score. */
export const MAX_SHIFT = 2;
/** The brake: larger means smaller, safer corrections from few scores. */
const LAMBDA = 20;
const BIAS_LAMBDA = 6;

const W_OWN = 1;
const W_REGION = 0.5;
const W_RETURN = 0.75;
const W_WISH = 0.5;
/**
 * How far (in trait space) the profile trusts what it learned. A country unlike every country
 * the user has scored gets a smaller correction, so a few European scores do not move Mozambique.
 */
const REACH = 3;

export type Mix = Record<AttractionType, number>;

/** Attraction counts by type per country, from src/data/curated/mix.txt. */
export function parseMix(text: string): Map<string, Mix> {
  const out = new Map<string, Mix>();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [iso, ...counts] = line.split('|');
    out.set(iso, Object.fromEntries(ATTRACTION_TYPES.map((t, i) => [t, Number(counts[i]) || 0])) as Mix);
  }
  return out;
}

export const MIX = parseMix(mixText);

function share(m: Mix | undefined, ...types: AttractionType[]): number {
  if (!m) return 0;
  const total = ATTRACTION_TYPES.reduce((a, t) => a + m[t], 0);
  return total ? types.reduce((a, t) => a + m[t], 0) / total : 0;
}

function warmth(c: Country): number {
  const months = c.best.length ? c.best : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  return months.reduce((a, m) => a + c.temps[m - 1], 0) / months.length;
}

interface Trait {
  id: string;
  /** Shown on the profile screen. */
  label: string;
  /** Reasons when higher values raise / lower the score; each must read right both for a country with more and with less of the trait. */
  likes: string;
  dislikes: string;
  value: (c: Country) => number;
  /** Attraction type, for the "seen" signal. */
  types?: AttractionType[];
}

export const TRAITS: Trait[] = [
  { id: 'beach', label: 'Plaże i morze', likes: 'lubisz plaże i morze', dislikes: 'plaże mniej Cię ciągną', value: (c) => share(MIX.get(c.iso), 'plaza'), types: ['plaza'] },
  { id: 'mountains', label: 'Góry', likes: 'lubisz góry', dislikes: 'góry mniej Cię ciągną', value: (c) => share(MIX.get(c.iso), 'gory'), types: ['gory'] },
  {
    id: 'culture',
    label: 'Miasta i zabytki',
    likes: 'lubisz miasta i zabytki',
    dislikes: 'miasta i zabytki mniej Cię ciągną',
    value: (c) => share(MIX.get(c.iso), 'miasto', 'zabytek', 'muzeum'),
    types: ['miasto', 'zabytek', 'muzeum'],
  },
  { id: 'nature', label: 'Przyroda i parki', likes: 'lubisz przyrodę', dislikes: 'przyroda mniej Cię ciągnie', value: (c) => share(MIX.get(c.iso), 'natura'), types: ['natura'] },
  { id: 'warm', label: 'Ciepło w najlepszym terminie', likes: 'lubisz ciepło', dislikes: 'wolisz chłodniejszy klimat', value: warmth },
  { id: 'flight', label: 'Długi lot z Warszawy', likes: 'ciągną Cię dalekie kierunki', dislikes: 'wolisz krótkie loty', value: (c) => Math.log(flightTime(c)) },
  { id: 'cost', label: 'Ceny wyższe niż w Polsce', likes: 'częściej wybierasz droższe kraje', dislikes: 'wolisz tańsze kraje', value: (c) => c.cost },
  { id: 'water', label: 'Woda z kranu, standard', likes: 'cenisz czystość i wodę z kranu', dislikes: 'standard sanitarny nie jest dla Ciebie kluczowy', value: (c) => (c.water === 1 ? 1 : c.water === 2 ? 0.5 : 0) },
  { id: 'eu', label: 'Unia Europejska', likes: 'lubisz kraje UE', dislikes: 'ciągnie Cię poza UE', value: (c) => (EEA.has(c.iso) ? 1 : 0) },
  { id: 'visa', label: 'Wiza lub e-wiza', likes: 'ciągną Cię kierunki z wizą', dislikes: 'wolisz kraje bez wiz', value: (c) => (visaFree(c) ? 0 : 1) },
  { id: 'vax', label: 'Szczepienia przed wyjazdem', likes: 'ciągnie Cię egzotyka', dislikes: 'wolisz kraje bez szczepień', value: (c) => (c.vax.length ? 1 : 0) },
  { id: 'english', label: 'Angielski na miejscu', likes: 'cenisz angielski na miejscu', dislikes: 'angielski nie jest dla Ciebie ważny', value: (c) => c.english },
  { id: 'claude', label: 'Wysoka ocena Claude’a', likes: 'oceniasz bardziej zdecydowanie niż Claude', dislikes: 'oceniasz łagodniej niż Claude', value: (c) => c.score },
];

/** Standardised traits (mean 0, spread 1 across all countries), so weights compare. */
export function traitMatrix(countries: readonly Country[]): Map<string, number[]> {
  const raw = countries.map((c) => TRAITS.map((t) => t.value(c)));
  const k = TRAITS.length;
  const mean = Array.from({ length: k }, (_, j) => raw.reduce((a, r) => a + r[j], 0) / raw.length);
  const sd = Array.from({ length: k }, (_, j) => Math.sqrt(raw.reduce((a, r) => a + (r[j] - mean[j]) ** 2, 0) / raw.length) || 1);
  return new Map(countries.map((c, i) => [c.iso, raw[i].map((v, j) => (v - mean[j]) / sd[j])]));
}

let matrix: Map<string, number[]> | null = null;
const traitsOf = (iso: string) => (matrix ??= traitMatrix(COUNTRIES)).get(iso);

export interface ProfileInput {
  /** The user's own country scores. */
  own: Record<string, number>;
  /** The user's own region scores with the app's, by country. */
  regions: { iso: string; own: number; app: number }[];
  /** Countries with two or more trips. */
  returns: ReadonlySet<string>;
  /** Countries on the wish list (not visited). */
  wish: ReadonlySet<string>;
  /** Attractions ticked as seen, counted by type. */
  seenTypes: Mix | null;
}

export interface Weight {
  id: string;
  label: string;
  /** Points of score per step (one spread) of the trait. */
  value: number;
}

export interface Shift {
  iso: string;
  /** Claude's score. */
  from: number;
  to: number;
  /** Rounded change, -2 to +2 (never 0 in `changes`). */
  delta: number;
  raw: number;
  reason: string;
}

export interface Profile {
  /** Own scores it learns from (countries and regions). */
  ratings: number;
  active: boolean;
  bias: number;
  weights: Weight[];
  /** By country, for countries without an own score. */
  shifts: Map<string, Shift>;
}

/** Solves A x = b (A symmetric positive definite, small) by Gaussian elimination. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const p = m[col][col] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / p;
      if (f) for (let k = col; k <= n; k++) m[r][k] -= f * m[col][k];
    }
  }
  return m.map((row, i) => row[n] / (row[i] || 1e-12));
}

const roundShift = (v: number) => Math.sign(v) * Math.min(MAX_SHIFT, Math.floor(Math.abs(v) + 0.5));

/** What the ticked attractions say: a small nudge towards the types of places the user visits. */
function seenPrior(seenTypes: Mix | null): number[] {
  const prior = TRAITS.map(() => 0);
  if (!seenTypes) return prior;
  const total = ATTRACTION_TYPES.reduce((a, t) => a + seenTypes[t], 0);
  if (total < 5) return prior;
  const all = [...MIX.values()].reduce((acc, m) => {
    for (const t of ATTRACTION_TYPES) acc[t] += m[t];
    return acc;
  }, Object.fromEntries(ATTRACTION_TYPES.map((t) => [t, 0])) as Mix);
  const allTotal = ATTRACTION_TYPES.reduce((a, t) => a + all[t], 0);
  TRAITS.forEach((t, j) => {
    if (!t.types) return;
    const mine = t.types.reduce((a, x) => a + seenTypes[x], 0) / total;
    const base = t.types.reduce((a, x) => a + all[x], 0) / allTotal;
    prior[j] = Math.max(-0.3, Math.min(0.3, 2 * (mine - base)));
  });
  return prior;
}

/** One sentence on why: the traits that push this country's score the most in the same direction. */
function reasonFor(x: number[], w: number[], bias: number, sign: number): string {
  const parts = TRAITS.map((t, j) => ({ text: w[j] > 0 ? t.likes : t.dislikes, contrib: x[j] * w[j] }))
    .filter((p) => Math.sign(p.contrib) === sign && Math.abs(p.contrib) >= 0.08)
    .sort((a, b) => Math.abs(b.contrib) - Math.abs(a.contrib))
    .slice(0, 2)
    .map((p) => p.text);
  if (!parts.length && Math.sign(bias) === sign) parts.push(bias > 0 ? 'oceniasz ogólnie wyżej niż Claude' : 'oceniasz ogólnie niżej niż Claude');
  return parts.length ? `Twój profil: ${parts.join(', ')}.` : 'Twój profil: kilka cech naraz.';
}

export function computeProfile(input: ProfileInput, countries: readonly Country[] = COUNTRIES, brake = { lambda: LAMBDA, bias: BIAS_LAMBDA }): Profile {
  const xs = countries === COUNTRIES ? null : traitMatrix(countries);
  const x = (iso: string) => (xs ? xs.get(iso) : traitsOf(iso));
  const k = TRAITS.length;
  const rows: { x: number[]; y: number; w: number }[] = [];
  const byIso = new Map(countries.map((c) => [c.iso, c]));
  for (const [iso, own] of Object.entries(input.own)) {
    const c = byIso.get(iso);
    const v = x(iso);
    if (c && v) rows.push({ x: v, y: own - c.score, w: W_OWN });
  }
  for (const r of input.regions) {
    const v = x(r.iso);
    if (v) rows.push({ x: v, y: r.own - r.app, w: W_REGION });
  }
  const ratings = Object.keys(input.own).filter((iso) => byIso.has(iso)).length + input.regions.length;
  // Implied liking, capped so one trip or wish cannot outweigh a real score.
  const implied = (iso: string, level: number, w: number) => {
    const c = byIso.get(iso);
    const v = x(iso);
    if (c && v && input.own[iso] == null) rows.push({ x: v, y: Math.max(0, Math.min(MAX_SHIFT, level - c.score)), w });
  };
  for (const iso of input.returns) implied(iso, 9, W_RETURN);
  for (const iso of input.wish) implied(iso, 8, W_WISH);

  const empty: Profile = { ratings, active: false, bias: 0, weights: [], shifts: new Map() };
  if (ratings < MIN_RATINGS) return empty;

  // Ridge regression with an intercept: (X'WX + L) b = X'Wy + L b0.
  const n = k + 1;
  const a = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const rhs = new Array<number>(n).fill(0);
  for (const r of rows) {
    const v = [1, ...r.x];
    for (let i = 0; i < n; i++) {
      rhs[i] += r.w * v[i] * r.y;
      for (let j = 0; j < n; j++) a[i][j] += r.w * v[i] * v[j];
    }
  }
  const prior = [0, ...seenPrior(input.seenTypes)];
  for (let i = 0; i < n; i++) {
    const l = i === 0 ? brake.bias : brake.lambda;
    a[i][i] += l;
    rhs[i] += l * prior[i];
  }
  const beta = solve(a, rhs);
  const bias = beta[0];
  const w = beta.slice(1);

  const anchors = rows.map((r) => r.x);
  const reach = (v: number[]) =>
    Math.max(0, ...anchors.map((a) => Math.exp(-a.reduce((acc, ai, j) => acc + (ai - v[j]) ** 2, 0) / (2 * REACH * REACH))));

  const shifts = new Map<string, Shift>();
  for (const c of countries) {
    if (input.own[c.iso] != null) continue;
    const v = x(c.iso);
    if (!v) continue;
    const raw = (bias + v.reduce((acc, xi, j) => acc + xi * w[j], 0)) * reach(v);
    const delta = roundShift(raw);
    const to = Math.max(1, Math.min(10, c.score + delta));
    shifts.set(c.iso, { iso: c.iso, from: c.score, to, delta: to - c.score, raw, reason: delta ? reasonFor(v, w, bias, Math.sign(delta)) : '' });
  }
  const weights = TRAITS.map((t, j) => ({ id: t.id, label: t.label, value: w[j] }))
    .filter((t) => Math.abs(t.value) >= 0.05)
    .sort((p, q) => Math.abs(q.value) - Math.abs(p.value));
  return { ratings, active: true, bias, weights, shifts };
}

/* ---------- In the app ---------- */

const KEY = 'traveleo.profile';
const storage = typeof localStorage !== 'undefined' ? localStorage : null;

/** "Dopasowuj oceny do mnie": on unless switched off. */
export const profileOn = signal(storage?.getItem(KEY) !== 'off');

export function setProfileOn(on: boolean): void {
  profileOn.value = on;
  storage?.setItem(KEY, on ? 'on' : 'off');
}

/** Types of the attractions ticked as seen; loaded from the places files of those countries. */
export const seenTypes = signal<Mix | null>(null);

let watching = false;

/** Keeps `seenTypes` in step with the ticks. Call once at start. */
export function watchSeenTypes(): void {
  if (watching) return;
  watching = true;
  let run = 0;
  effect(() => {
    const keys = Object.keys(seen.value);
    const n = ++run;
    const isos = [...new Set(keys.map((k) => k.split('/')[0]))];
    void Promise.all(isos.map((iso) => loadPlaces(iso)))
      .then((all) => {
        if (n !== run) return;
        const types = new Map(all.flatMap((p) => p.attractions.map((a) => [a.key, a.type] as const)));
        const counts = Object.fromEntries(ATTRACTION_TYPES.map((t) => [t, 0])) as Mix;
        for (const key of keys) {
          const t = types.get(key);
          if (t) counts[t]++;
        }
        seenTypes.value = counts;
      })
      .catch(() => undefined);
  });
}

export const profile = computed(() => {
  const own: Record<string, number> = {};
  for (const s of Object.values(statuses.value)) if (s.score != null) own[s.iso] = s.score;
  const regions = Object.values(regionScores.value).flatMap((r) => {
    const reg = regionByKey(r.key);
    return reg ? [{ iso: reg.iso, own: r.score, app: reg.score }] : [];
  });
  const count = new Map<string, number>();
  for (const t of trips.value) count.set(t.iso, (count.get(t.iso) ?? 0) + 1);
  const returns = new Set([...count].filter(([, n]) => n >= 2).map(([iso]) => iso));
  return computeProfile({ own, regions, returns, wish: wished.value, seenTypes: seenTypes.value });
});

/** The profile's change for a country, when it is on and has one. */
export function shiftOf(iso: string): Shift | null {
  if (!profileOn.value) return null;
  const p = profile.value;
  if (!p.active) return null;
  const s = p.shifts.get(iso);
  return s && s.delta !== 0 ? s : null;
}

/** The score the app shows: the user's own, else Claude's adjusted by the profile. */
export function myScore(c: Country): number {
  const own = statuses.value[c.iso]?.score;
  if (own != null) return own;
  return shiftOf(c.iso)?.to ?? c.score;
}

/** The profile's biggest changes, largest first. */
export const biggestShifts = computed(() =>
  [...profile.value.shifts.values()]
    .filter((s) => s.delta !== 0)
    .sort((a, b) => Math.abs(b.raw) - Math.abs(a.raw) || (country(a.iso)?.name ?? '').localeCompare(country(b.iso)?.name ?? '', 'pl')),
);
