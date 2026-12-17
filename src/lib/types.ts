export type Continent = 'EU' | 'AF' | 'AS' | 'NA' | 'SA' | 'OC';

export interface City {
  name: string;
  pop: number;
  lat: number;
  lon: number;
}

/** Facts from open datasets (scripts/build-data.mjs). */
export interface BaseCountry {
  iso: string;
  iso3: string;
  n: string | null;
  name: string;
  nameEn: string;
  official: string;
  capital: string;
  capLat: number;
  capLon: number;
  tz: string;
  continent: Continent;
  subregion: string;
  currencies: { code: string; symbol: string }[];
  languages: string[];
  lat: number;
  lon: number;
  area: number;
  landlocked: boolean;
  cities: City[];
  emergency: { police: string; ambulance: string; fire: string } | null;
}

/** Entry rules for Polish citizens. */
export type Entry =
  | { kind: 'ID' }
  | { kind: 'ID90' }
  | { kind: 'P'; days: number }
  | { kind: 'ETA'; days: number }
  | { kind: 'EV'; days: number }
  | { kind: 'VOA'; days: number }
  | { kind: 'V' };

/** Hand-curated facts (src/data/curated/*.txt). */
export interface Curated {
  capitalPl: string;
  /** "Would I go" score, 1-10. */
  score: number;
  /** Cost of living vs Poland, in percent (0 = like Poland). */
  cost: number;
  drive: 'L' | 'R';
  plugs: string[];
  voltage: number;
  /** 0 none, 1 round up, 2 about 10%, 3 15-20%. */
  tip: 0 | 1 | 2 | 3;
  /** 1 poor, 2 fair, 3 good. */
  english: 1 | 2 | 3;
  /** 0 not drinkable, 1 drinkable, 2 drinkable but locals prefer bottled. */
  water: 0 | 1 | 2;
  entry: Entry;
  /** Best months to go, 1-12. */
  best: number[];
  /** Average monthly temperature in the capital, January to December. */
  temps: number[];
  /** A: hepatitis A/typhoid, Y: yellow fever certificate, y: yellow fever recommended, M: malaria. */
  vax: string[];
  dishes: string[];
  why: string;
}

export type Country = BaseCountry & Curated;

export type CountryStatus = 'visited' | 'wish';

export interface StatusRecord {
  iso: string;
  status: CountryStatus | null;
  /** The user's own score, overriding the app's. */
  score: number | null;
  updatedAt: string;
}

export interface Trip {
  id: string;
  iso: string;
  /** Free text: region, island or city. */
  region: string;
  from: string;
  to: string | null;
  /** Where the region is, from geocoding; null when not found. */
  lat: number | null;
  lon: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomCollection {
  id: string;
  name: string;
  isos: string[];
  createdAt: string;
  updatedAt: string;
}

/** An attraction the user has seen ("Widziałem"). */
export interface SeenRecord {
  /** Attraction key, e.g. "ES/alhambra". */
  key: string;
  at: string;
}

/** The user's own score for a region, overriding the app's. */
export interface RegionScore {
  /** Region key, e.g. "ES/kanary". */
  key: string;
  score: number;
  updatedAt: string;
}
