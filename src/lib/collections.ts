import { COUNTRIES, CONTINENTS, EU } from './countries';
import type { Country, CustomCollection } from './types';

export interface CollectionView {
  id: string;
  name: string;
  hint: string;
  ink: string;
  /** Country codes, or continent codes for the continents collection. */
  items: string[];
  got: number;
  all: number;
  custom: boolean;
  kind: 'countries' | 'continents';
}

const SCHENGEN = [...EU].filter((iso) => iso !== 'IE' && iso !== 'CY').concat(['IS', 'LI', 'NO', 'CH']);
const MEDITERRANEAN = 'ES FR MC IT MT SI HR BA ME AL GR TR CY SY LB IL EG LY TN DZ MA'.split(' ');
const NORDIC = 'DK FI IS NO SE'.split(' ');

const INKS = ['#24476B', '#3E6F4E', '#B4471E', '#85600B', '#6B4A8A', '#0E2233'];

function nameList(isos: string[], visited: ReadonlySet<string>, max = 2): string {
  const left = COUNTRIES.filter((c) => isos.includes(c.iso) && !visited.has(c.iso));
  return left.slice(0, max).map((c) => c.name).join(', ');
}

function countriesCollection(id: string, name: string, hint: string, ink: string, isos: string[], visited: ReadonlySet<string>, custom = false): CollectionView {
  const got = isos.filter((iso) => visited.has(iso)).length;
  return { id, name, hint, ink, items: isos, got, all: isos.length, custom, kind: 'countries' };
}

export function allCollections(
  visited: ReadonlySet<string>,
  scoreOf: (c: Country) => number,
  custom: readonly CustomCollection[],
): CollectionView[] {
  const tens = COUNTRIES.filter((c) => scoreOf(c) === 10).map((c) => c.iso);
  const continentsDone = CONTINENTS.filter((k) => COUNTRIES.some((c) => c.continent === k.id && visited.has(c.iso)));
  const left = (isos: string[], fallback: string) => {
    const names = nameList(isos, visited);
    return names ? `Jeszcze: ${names}` : fallback;
  };
  const list: CollectionView[] = [
    countriesCollection('eu', 'Unia Europejska', left([...EU], 'Cała Unia zaliczona!'), INKS[0], [...EU], visited),
    countriesCollection('schengen', 'Strefa Schengen', 'Bez kontroli granicznych, na dowód', INKS[1], SCHENGEN, visited),
    countriesCollection('med', 'Morze Śródziemne', 'Kraje z wybrzeżem', INKS[2], MEDITERRANEAN, visited),
    countriesCollection('tens', 'Moje dziesiątki', 'Kraje z oceną 10', INKS[3], tens, visited),
    countriesCollection('nordic', 'Nordyckie', 'Skandynawia, Finlandia, Islandia', INKS[4], NORDIC, visited),
    {
      id: 'continents',
      name: 'Kontynenty',
      hint: continentsDone.length ? `${continentsDone.map((k) => k.name).join(', ')}` : 'Każdy zamieszkany kontynent',
      ink: INKS[5],
      items: CONTINENTS.map((k) => k.id),
      got: continentsDone.length,
      all: CONTINENTS.length,
      custom: false,
      kind: 'continents',
    },
  ];
  for (const [i, c] of custom.entries()) {
    list.push(countriesCollection(c.id, c.name, 'Twoja kolekcja', INKS[i % INKS.length], c.isos, visited, true));
  }
  return list;
}

export function isComplete(c: CollectionView): boolean {
  return c.all > 0 && c.got >= c.all;
}

