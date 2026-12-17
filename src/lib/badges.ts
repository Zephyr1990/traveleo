import { CONTINENTS, country, fold, WARSAW } from './countries';
import { bearing, direction, distanceKm, EARTH_KM, MOON_KM, type Direction, type Point } from './geo';
import { regionsOf } from './regions';
import { tripPoint } from './stats';
import type { Continent, Trip } from './types';

export type BadgeGroup = 'count' | 'continents' | 'distance' | 'rhythm' | 'style';

export const BADGE_GROUPS: { id: BadgeGroup; title: string; ink: string }[] = [
  { id: 'count', title: 'Liczba krajów', ink: '#B4471E' },
  { id: 'continents', title: 'Kontynenty i kierunki', ink: '#24476B' },
  { id: 'distance', title: 'Dystans', ink: '#85600B' },
  { id: 'rhythm', title: 'Rytm podróżowania', ink: '#3E6F4E' },
  { id: 'style', title: 'Styl wyjazdów', ink: '#6B4A8A' },
];

/** Island countries, where any trip counts as an island trip. */
const ISLAND_COUNTRIES = new Set(
  'MT CY IS IE GB JP PH ID LK MV MU SC CV BS BB CU JM DO HT TT AG DM GD KN LC VC NZ FJ WS TO VU SB PG KI MH FM NR PW TV TW SG BH KM MG ST BN TL'.split(' '),
);

/** Words that mark a region as an island: they match the start of a word ("kanar" finds "Kanary"). */
const ISLAND_PREFIXES = [
  'wysp', 'island', 'isla', 'isola', 'insel', 'nisi',
  'teneryf', 'tenerif', 'gran canaria', 'lanzarot', 'fuerteventur', 'la palma', 'la gomera', 'el hierro', 'kanar', 'canari',
  'majork', 'mallorc', 'minork', 'menorc', 'ibiz', 'formentera', 'balear',
  'madera', 'madeir', 'azor', 'porto santo',
  'kret', 'crete', 'rodos', 'rhodes', 'korfu', 'corfu', 'zakynt', 'zante', 'kefaloni', 'santorin', 'mykon', 'naksos', 'naxos', 'paros', 'lesbos', 'samos', 'chios', 'thassos', 'tasos', 'skiathos', 'eubea', 'lefkada', 'cyklad', 'cyclad',
  'sycyli', 'sicil', 'sardyn', 'sardegn', 'sardini', 'capri', 'ischia', 'korsyk', 'corse', 'corsic',
  'korcul', 'gotland', 'olandi', 'bornholm', 'lofot', 'svalbard', 'spitsbergen', 'wyspy owcze', 'rugi', 'rugen', 'uznam', 'usedom', 'wolin',
  'lombok', 'phuket', 'samui', 'langkawi', 'penang', 'boracay', 'palawan', 'hokkaido', 'okinaw', 'jeju', 'hainan',
  'zanzibar', 'hawaj', 'hawaii', 'tasmani', 'galapag',
];

/** Short island names that must match a whole word, so "Rab" does not find "Rabat". */
const ISLAND_WORDS = ['ile', 'kos', 'rab', 'pag', 'vis', 'krk', 'cres', 'hvar', 'brac', 'koh', 'bali', 'cebu', 'maui', 'oahu', 'elba', 'evia'];

export function isIslandTrip(t: Trip): boolean {
  if (ISLAND_COUNTRIES.has(t.iso)) return true;
  const text = ` ${fold(t.region).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return ISLAND_PREFIXES.some((w) => text.includes(` ${fold(w)}`)) || ISLAND_WORDS.some((w) => text.includes(` ${w} `));
}

function season(month: number): 'winter' | 'spring' | 'summer' | 'autumn' {
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

export interface BadgeContext {
  trips: readonly Trip[];
  /** Countries marked visited without any trip. */
  markedOnly: ReadonlySet<string>;
  /** Region key of each trip that lies in a known region, by trip id. */
  tripRegions?: Readonly<Record<string, string>>;
}

/** A country counts as known inside out when every one of its regions (at least 3) has a trip. */
const MIN_REGIONS_FOR_COMPLETE = 3;

interface Facts {
  visited: Set<string>;
  continents: Set<Continent>;
  points: Point[];
  totalKm: number;
  maxKm: number;
  directions: Set<Direction>;
  streak: number;
  maxPerYear: number;
  seasons: number;
  winterEscape: boolean;
  islands: number;
  maxTripsInCountry: number;
  maxRegionsInCountry: number;
  completeCountries: number;
}

function facts(ctx: BadgeContext): Facts {
  const visited = new Set([...ctx.markedOnly, ...ctx.trips.map((t) => t.iso)]);
  const continents = new Set<Continent>();
  for (const iso of visited) {
    const c = country(iso);
    if (c) continents.add(c.continent);
  }
  const tripPoints = ctx.trips.map(tripPoint);
  const points: Point[] = [...tripPoints];
  for (const iso of ctx.markedOnly) {
    const c = country(iso);
    if (c && !ctx.trips.some((t) => t.iso === iso)) points.push({ lat: c.capLat, lon: c.capLon });
  }
  let totalKm = 0;
  let maxKm = 0;
  for (const p of tripPoints) {
    const km = distanceKm(WARSAW, p);
    totalKm += 2 * km;
    maxKm = Math.max(maxKm, km);
  }
  const directions = new Set<Direction>();
  for (const p of points) {
    if (distanceKm(WARSAW, p) > 1000) directions.add(direction(bearing(WARSAW, p)));
  }
  const perYear = new Map<number, number>();
  for (const t of ctx.trips) {
    const y = Number(t.from.slice(0, 4));
    perYear.set(y, (perYear.get(y) ?? 0) + 1);
  }
  const years = [...perYear.keys()].sort((a, b) => a - b);
  let streak = 0;
  let run = 0;
  for (let i = 0; i < years.length; i++) {
    run = i > 0 && years[i] === years[i - 1] + 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
  }
  const seasons = new Set(ctx.trips.map((t) => season(Number(t.from.slice(5, 7))))).size;
  const winterEscape = ctx.trips.some((t) => season(Number(t.from.slice(5, 7))) === 'winter' && tripPoint(t).lat < 30);
  const islandKeys = new Set(ctx.trips.filter(isIslandTrip).map((t) => `${t.iso}:${fold(t.region) || t.iso}`));
  const byCountry = new Map<string, Trip[]>();
  for (const t of ctx.trips) byCountry.set(t.iso, [...(byCountry.get(t.iso) ?? []), t]);
  let maxTripsInCountry = 0;
  let maxRegionsInCountry = 0;
  for (const list of byCountry.values()) {
    maxTripsInCountry = Math.max(maxTripsInCountry, list.length);
    maxRegionsInCountry = Math.max(maxRegionsInCountry, new Set(list.map((t) => fold(t.region)).filter(Boolean)).size);
  }
  const regionKeys = new Set(ctx.trips.map((t) => ctx.tripRegions?.[t.id]).filter((k): k is string => !!k));
  let completeCountries = 0;
  for (const iso of new Set(ctx.trips.map((t) => t.iso))) {
    const all = regionsOf(iso);
    if (all.length >= MIN_REGIONS_FOR_COMPLETE && all.every((r) => regionKeys.has(r.key))) completeCountries++;
  }
  return {
    visited,
    continents,
    points,
    totalKm,
    maxKm,
    directions,
    streak,
    maxPerYear: Math.max(0, ...perYear.values()),
    seasons,
    winterEscape,
    islands: islandKeys.size,
    maxTripsInCountry,
    maxRegionsInCountry,
    completeCountries,
  };
}

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  glyph: string;
  name: string;
  description: string;
  need: number;
  unit?: string;
  have: (f: Facts) => number;
}

const count = (n: number, name: string): BadgeDef => ({
  id: `count-${n}`,
  group: 'count',
  glyph: String(n),
  name,
  description: n === 1 ? 'Pierwszy odwiedzony kraj' : `${n} odwiedzonych krajów`,
  need: n,
  have: (f) => f.visited.size,
});

const continent = (id: Continent): BadgeDef => {
  const k = CONTINENTS.find((x) => x.id === id)!;
  return {
    id: `continent-${id}`,
    group: 'continents',
    glyph: k.short,
    name: k.name.replace('Ameryka Północna', 'Ameryka Pn.').replace('Ameryka Południowa', 'Ameryka Pd.'),
    description: `Pierwszy kraj: ${k.name}`,
    need: 1,
    have: (f) => (f.continents.has(id) ? 1 : 0),
  };
};

export const BADGES: BadgeDef[] = [
  count(1, 'Pierwszy stempel'),
  count(10, 'Obieżyświat'),
  count(25, 'Ćwierć setki'),
  count(50, 'Pół setki'),
  count(100, 'Setka'),
  ...CONTINENTS.map((k) => continent(k.id)),
  {
    id: 'continents-all',
    group: 'continents',
    glyph: '6/6',
    name: 'Wszystkie kontynenty',
    description: 'Kraj na każdym zamieszkanym kontynencie',
    need: 6,
    have: (f) => f.continents.size,
  },
  {
    id: 'directions',
    group: 'continents',
    glyph: 'N E S W',
    name: 'Cztery strony świata',
    description: 'Podróże ponad 1000 km od Warszawy na północ, wschód, południe i zachód',
    need: 4,
    have: (f) => f.directions.size,
  },
  { id: 'km-10k', group: 'distance', glyph: '10K', name: '10 000 km', description: 'Łącznie 10 000 km w linii prostej', need: 10000, unit: 'km', have: (f) => Math.round(f.totalKm) },
  { id: 'km-earth', group: 'distance', glyph: '1×', name: 'Okrążenie Ziemi', description: 'Łącznie tyle, co obwód Ziemi (40 075 km)', need: EARTH_KM, unit: 'km', have: (f) => Math.round(f.totalKm) },
  { id: 'km-moon', group: 'distance', glyph: '384K', name: 'Do Księżyca', description: 'Łącznie tyle, co do Księżyca (384 400 km)', need: MOON_KM, unit: 'km', have: (f) => Math.round(f.totalKm) },
  { id: 'long-jump', group: 'distance', glyph: '5000', name: 'Daleki skok', description: 'Jedna podróż dalej niż 5000 km od Warszawy', need: 5000, unit: 'km', have: (f) => Math.round(f.maxKm) },
  { id: 'equator', group: 'distance', glyph: '0°', name: 'Za równik', description: 'Podróż na półkulę południową', need: 1, have: (f) => (f.points.some((p) => p.lat < 0) ? 1 : 0) },
  { id: 'polar', group: 'distance', glyph: '66°', name: 'Za koło polarne', description: 'Podróż za koło podbiegunowe', need: 1, have: (f) => (f.points.some((p) => Math.abs(p.lat) > 66.56) ? 1 : 0) },
  { id: 'streak', group: 'rhythm', glyph: '3 LATA', name: 'Seria', description: 'Podróż 3 lata z rzędu', need: 3, unit: 'lata', have: (f) => f.streak },
  { id: 'year-4', group: 'rhythm', glyph: '4/ROK', name: 'Rok podróżnika', description: '4 podróże w jednym roku', need: 4, have: (f) => f.maxPerYear },
  { id: 'seasons', group: 'rhythm', glyph: '4 PORY', name: 'Cztery pory roku', description: 'Wyjazdy wiosną, latem, jesienią i zimą', need: 4, have: (f) => f.seasons },
  { id: 'winter', group: 'rhythm', glyph: 'ZIMA', name: 'Zimowa ucieczka', description: 'Wyjazd od grudnia do lutego w ciepłe miejsce (na południe od 30° N)', need: 1, have: (f) => (f.winterEscape ? 1 : 0) },
  { id: 'islands', group: 'style', glyph: 'WYSPY', name: 'Wyspiarz', description: '5 podróży na wyspy', need: 5, have: (f) => f.islands },
  { id: 'return', group: 'style', glyph: '2×', name: 'Powrót', description: 'Drugi wyjazd do tego samego kraju', need: 2, have: (f) => f.maxTripsInCountry },
  { id: 'regions', group: 'style', glyph: '3 REG', name: 'Odkrywca regionów', description: '3 różne regiony jednego kraju', need: 3, have: (f) => f.maxRegionsInCountry },
  {
    id: 'country-complete',
    group: 'style',
    glyph: '100%',
    name: 'Kraj na wylot',
    description: 'Podróże do wszystkich regionów jednego kraju (np. 7 regionów Hiszpanii)',
    need: 1,
    have: (f) => f.completeCountries,
  },
];

export interface BadgeState {
  def: BadgeDef;
  have: number;
  done: boolean;
  /** Start date of the trip that earned it; null if earned without a dated trip or not earned. */
  earnedAt: string | null;
}

export function evaluateBadges(ctx: BadgeContext): BadgeState[] {
  const ordered = [...ctx.trips].sort((a, b) => a.from.localeCompare(b.from) || a.createdAt.localeCompare(b.createdAt));
  const earnedAt = new Map<string, string | null>();
  // Badges earned by marked-only countries count from the start, without a date.
  const start = facts({ trips: [], markedOnly: ctx.markedOnly, tripRegions: ctx.tripRegions });
  for (const b of BADGES) if (b.have(start) >= b.need) earnedAt.set(b.id, null);
  for (let i = 0; i < ordered.length; i++) {
    const f = facts({ trips: ordered.slice(0, i + 1), markedOnly: ctx.markedOnly, tripRegions: ctx.tripRegions });
    for (const b of BADGES) if (!earnedAt.has(b.id) && b.have(f) >= b.need) earnedAt.set(b.id, ordered[i].from);
  }
  const final = facts({ trips: ordered, markedOnly: ctx.markedOnly, tripRegions: ctx.tripRegions });
  return BADGES.map((def) => {
    const have = def.have(final);
    const done = have >= def.need;
    return { def, have, done, earnedAt: done ? (earnedAt.get(def.id) ?? null) : null };
  });
}

/** The badge earned most recently (by trip date). */
export function latestBadge(states: readonly BadgeState[]): BadgeState | null {
  return states.filter((s) => s.done && s.earnedAt).sort((a, b) => b.earnedAt!.localeCompare(a.earnedAt!))[0] ?? null;
}

/** The locked badge closest to being earned. */
export function nextBadge(states: readonly BadgeState[]): BadgeState | null {
  return states.filter((s) => !s.done).sort((a, b) => b.have / b.def.need - a.have / a.def.need)[0] ?? null;
}
