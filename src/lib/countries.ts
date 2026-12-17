import base from '../data/countries.json';
import europe from '../data/curated/europe.txt?raw';
import asia from '../data/curated/asia.txt?raw';
import africa from '../data/curated/africa.txt?raw';
import americas from '../data/curated/americas.txt?raw';
import oceania from '../data/curated/oceania.txt?raw';
import { parseCurated } from './curated';
import type { BaseCountry, Continent, Country } from './types';

function merge(): Country[] {
  const curated = new Map([europe, asia, africa, americas, oceania].flatMap((t) => [...parseCurated(t)]));
  return (base as BaseCountry[]).map((c) => {
    const extra = curated.get(c.iso);
    if (!extra) throw new Error(`No curated data for ${c.iso}`);
    return { ...c, ...extra };
  });
}

/** All 197 countries, sorted by Polish name. */
export const COUNTRIES: readonly Country[] = merge();

export const COUNTRY_COUNT = COUNTRIES.length;

const BY_ISO = new Map(COUNTRIES.map((c) => [c.iso, c]));

export function country(iso: string): Country | undefined {
  return BY_ISO.get(iso);
}

export const HOME = BY_ISO.get('PL')!;

/** Warsaw, the starting point for distances and flights. */
export const WARSAW = { lat: 52.2297, lon: 21.0122 };

export const CONTINENTS: { id: Continent; name: string; short: string }[] = [
  { id: 'EU', name: 'Europa', short: 'EUR' },
  { id: 'AF', name: 'Afryka', short: 'AFR' },
  { id: 'AS', name: 'Azja', short: 'AZJ' },
  { id: 'NA', name: 'Ameryka Północna', short: 'A.PN' },
  { id: 'SA', name: 'Ameryka Południowa', short: 'A.PD' },
  { id: 'OC', name: 'Oceania', short: 'OCE' },
];

export const EU = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
export const EEA = new Set([...EU, 'IS', 'LI', 'NO']);

/** Folds Polish letters so "slowenia" finds "Słowenia". */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function searchCountries(query: string): Country[] {
  const q = fold(query.trim());
  if (!q) return [...COUNTRIES];
  return COUNTRIES.filter((c) => fold(c.name).includes(q) || fold(c.nameEn).includes(q) || fold(c.capitalPl).includes(q) || c.iso.toLowerCase() === q);
}

const SUBREGIONS: Record<string, string> = {
  'Southern Asia': 'Azja Południowa',
  'Southeast Europe': 'Europa Południowo-Wschodnia',
  'Northern Africa': 'Afryka Północna',
  'Southern Europe': 'Europa Południowa',
  'Middle Africa': 'Afryka Środkowa',
  Caribbean: 'Karaiby',
  'Western Asia': 'Azja Zachodnia',
  'South America': 'Ameryka Południowa',
  'Australia and New Zealand': 'Australia i Nowa Zelandia',
  'Central Europe': 'Europa Środkowa',
  'Western Europe': 'Europa Zachodnia',
  'Central America': 'Ameryka Środkowa',
  'Western Africa': 'Afryka Zachodnia',
  'Eastern Europe': 'Europa Wschodnia',
  'Southern Africa': 'Afryka Południowa',
  'South-Eastern Asia': 'Azja Południowo-Wschodnia',
  'Eastern Africa': 'Afryka Wschodnia',
  'Eastern Asia': 'Azja Wschodnia',
  'Northern Europe': 'Europa Północna',
  Melanesia: 'Melanezja',
  'North America': 'Ameryka Północna',
  'Central Asia': 'Azja Środkowa',
  Micronesia: 'Mikronezja',
  Polynesia: 'Polinezja',
};

export function subregionPl(c: { subregion: string }): string {
  return SUBREGIONS[c.subregion] ?? c.subregion;
}

/** Lower-case flag file under public/flags. */
export function flagUrl(iso: string): string {
  return `./flags/${iso.toLowerCase()}.svg`;
}
