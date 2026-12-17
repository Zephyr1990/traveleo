import { readdirSync, readFileSync } from 'node:fs';
import { geoArea, geoContains, geoDistance } from 'd3-geo';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, country } from '../src/lib/countries';
import { CuratedError } from '../src/lib/curated';
import { monthsText } from '../src/lib/dates';
import { countryAttractions, loadPlaces, mapsUrl, parsePlaces, regionAttractions, routeLength, wikiUrl } from '../src/lib/places';
import {
  AREA_COUNTRIES,
  hasRegions,
  loadRegionMap,
  parseRegions,
  regionAt,
  regionFromText,
  REGIONS,
  regionsOf,
  tripRegionId,
  type RegionShape,
} from '../src/lib/regions';
import { countryShape, mainland, type Shape } from '../src/lib/world';

const REGION_ISOS = [...new Set(REGIONS.map((r) => r.iso))];
const PLACE_ISOS = readdirSync('src/data/places')
  .filter((f) => f.endsWith('.txt'))
  .map((f) => f.slice(0, 2));

function world(): Shape[] {
  const topo = JSON.parse(readFileSync('src/data/world.json', 'utf8')) as Topology;
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<Polygon | MultiPolygon, { name: string }>;
  return fc.features.map((f): Shape => ({ ...f, properties: { name: f.properties.name, iso: (f.id as string | null) ?? null } }));
}

/** The world map leaves out the smaller islands, reefs and atolls of these countries, so their attractions may lie farther out. */
const ARCHIPELAGO_KM: Record<string, number> = { MV: 200, SC: 100, BZ: 50, HN: 50, FJ: 50, PW: 100, MH: 300 };

/** Within `km` of a shape: inside it, or near one of its vertices (shapes are simplified). */
function near(shape: { type: 'Feature'; geometry: Polygon | MultiPolygon }, lon: number, lat: number, km: number): boolean {
  if (geoContains(shape as never, [lon, lat])) return true;
  const g = shape.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.some((poly) => poly.some((ring) => ring.some((p) => geoDistance([lon, lat], p as [number, number]) * 6371 <= km)));
}

describe('regions data', () => {
  it('parses, with known countries and unique keys', () => {
    expect(REGIONS.length).toBeGreaterThan(40);
    for (const r of REGIONS) {
      expect(country(r.iso), r.key).toBeTruthy();
      expect(r.airports.length, r.key).toBeGreaterThan(0);
      expect(r.best.length, r.key).toBeGreaterThan(0);
    }
    expect(new Set(REGIONS.map((r) => r.key)).size).toBe(REGIONS.length);
  });

  it('keeps the list of area countries in step with the build script', () => {
    const script = readFileSync('scripts/build-regions.mjs', 'utf8');
    const m = /AREA_COUNTRIES = new Set\(\[([^\]]+)\]\)/.exec(script);
    expect(m).toBeTruthy();
    expect(new Set(m![1].match(/[A-Z]{2}/g))).toEqual(new Set(AREA_COUNTRIES));
  });

  it('has boundaries for every region and no others', async () => {
    for (const iso of REGION_ISOS) {
      const map = await loadRegionMap(iso);
      expect(map, iso).toBeTruthy();
      expect(new Set(map!.shapes.map((s) => s.properties.id)), iso).toEqual(new Set(regionsOf(iso).map((r) => r.id)));
      // A part turned inside out would cover most of the globe.
      for (const s of map!.shapes) expect(geoArea(s), `${iso}/${s.properties.id}`).toBeLessThan(0.2);
    }
  });

  it('rejects malformed lines', () => {
    expect(() => parseRegions('ES|kanary|Kanary|11|7|1-12|TFS|r:x|a|b|c')).toThrow(CuratedError);
    expect(() => parseRegions('ES|Kanary!|Kanary|9|7|1-12|TFS|r:x|a|b|c')).toThrow(CuratedError);
    expect(() => parseRegions('ES|kanary|Kanary|9|7|1-12|TFS')).toThrow(CuratedError);
  });
});

describe('places data', () => {
  it('has a places file only for real countries', () => {
    for (const iso of PLACE_ISOS) expect(country(iso), iso).toBeTruthy();
  });

  it('has attractions for every country', () => {
    expect(COUNTRIES.map((c) => c.iso).filter((iso) => !PLACE_ISOS.includes(iso))).toEqual([]);
  });

  it('gives each region 3-5 attractions and each card 3-5 top picks', async () => {
    for (const iso of PLACE_ISOS) {
      const p = await loadPlaces(iso);
      const regions = regionsOf(iso);
      const top = countryAttractions(p, regions.length > 0);
      expect(top.length, `${iso} card`).toBeGreaterThanOrEqual(3);
      expect(top.length, `${iso} card`).toBeLessThanOrEqual(5);
      for (const a of p.attractions) {
        if (regions.length) expect(regions.some((r) => r.id === a.region), `${a.key} region ${a.region}`).toBe(true);
        else expect(a.region, a.key).toBeNull();
      }
      for (const r of regions) {
        const n = regionAttractions(p, r.id).length;
        expect(n, r.key).toBeGreaterThanOrEqual(3);
        expect(n, r.key).toBeLessThanOrEqual(5);
      }
    }
  });

  it('puts every attraction inside its region or country', async () => {
    const w = world();
    for (const iso of PLACE_ISOS) {
      const p = await loadPlaces(iso);
      const map = await loadRegionMap(iso);
      for (const a of p.attractions) {
        if (map && a.region) {
          const shape = map.shapes.find((s) => s.properties.id === a.region)!;
          // Natural Earth 10m leaves out small islands (Ko Tao, Phi Phi), so areas allow the route tolerance.
          const km = AREA_COUNTRIES.has(iso) ? 40 : 25;
          expect(near(shape, a.lon, a.lat, km), `${a.key} in ${a.region}`).toBe(true);
        } else {
          const shape = countryShape(w, iso);
          if (shape) expect(near(shape, a.lon, a.lat, ARCHIPELAGO_KM[iso] ?? 25), `${a.key} in ${iso}`).toBe(true);
          else {
            // Tuvalu is too small for the world map: check against its capital instead.
            const c = country(iso)!;
            expect(geoDistance([c.capLon, c.capLat], [a.lon, a.lat]) * 6371, `${a.key} near ${c.capital}`).toBeLessThan(700);
          }
        }
      }
    }
  });

  it('gives every two-week area a route inside it', async () => {
    for (const iso of PLACE_ISOS.filter((x) => AREA_COUNTRIES.has(x))) {
      const p = await loadPlaces(iso);
      const map = (await loadRegionMap(iso))!;
      for (const r of regionsOf(iso)) {
        const stops = p.routes.get(r.id) ?? [];
        expect(stops.length, `${r.key} route`).toBeGreaterThanOrEqual(3);
        const { days } = routeLength(stops);
        expect(days, `${r.key} days`).toBeGreaterThanOrEqual(12);
        expect(days, `${r.key} days`).toBeLessThanOrEqual(15);
        const shape = map.shapes.find((s) => s.properties.id === r.id)!;
        for (const s of stops) expect(near(shape, s.lon, s.lat, 40), `${r.key}: ${s.name}`).toBe(true);
      }
      for (const key of p.routes.keys()) expect(regionsOf(iso).some((r) => r.id === key), `${iso} route ${key}`).toBe(true);
    }
  });

  it('parses lines and rejects malformed ones', () => {
    const p = parsePlaces(
      'ES',
      [
        'A|kanary|*|Park Narodowy Teide|Teneryfa|gory|Wulkan.|pl:Park Narodowy Teide|28.27|-16.64',
        'R|kanary|Puerto de la Cruz|3|północ wyspy|28.41|-16.55',
        'R|kanary|Lotnisko|0|wylot|28.04|-16.57',
      ].join('\n'),
    );
    expect(p.attractions[0]).toMatchObject({ key: 'ES/park-narodowy-teide', region: 'kanary', top: true, type: 'gory' });
    expect(routeLength(p.routes.get('kanary')!)).toEqual({ nights: 3, days: 4 });
    expect(() => parsePlaces('ES', 'A|-||X|Y|plaza|Z|pl:X|91|0')).toThrow(CuratedError);
    expect(() => parsePlaces('ES', 'A|-||X|Y|zoo|Z|pl:X|1|0')).toThrow(CuratedError);
    expect(() => parsePlaces('ES', 'A|-||X|Y|plaza|Z|X|1|0')).toThrow(CuratedError);
    expect(() => parsePlaces('ES', 'A|-||X|Y|plaza|Z|pl:X|1|0\nA|-||X|Y|plaza|Z|pl:X|1|0')).toThrow(/duplicate/);
  });

  it('links to Wikipedia search (never a dead link) and Google Maps', () => {
    expect(wikiUrl({ wiki: { lang: 'pl', title: 'Park Güell' } })).toBe(
      'https://pl.wikipedia.org/w/index.php?title=Specjalna%3ASzukaj&search=Park%20G%C3%BCell&go=Go',
    );
    expect(wikiUrl({ wiki: { lang: 'en', title: 'Dalt Vila' } })).toContain('https://en.wikipedia.org/w/index.php?title=Special%3ASearch&search=Dalt%20Vila');
    expect(mapsUrl({ name: 'Alhambra', place: 'Grenada' })).toBe('https://www.google.com/maps/search/?api=1&query=Alhambra%2C%20Grenada');
  });
});

describe('finding the region of a trip', () => {
  const es = regionsOf('ES');

  it('reads region names and aliases as whole words', () => {
    expect(regionFromText(es, 'Teneryfa')).toBe('kanary');
    expect(regionFromText(es, 'Puerto de la Cruz, Teneryfa')).toBe('kanary');
    expect(regionFromText(es, 'wyspy kanaryjskie')).toBe('kanary');
    expect(regionFromText(es, 'Barcelona i Girona')).toBe('katalonia');
    expect(regionFromText(es, 'Majorka')).toBe('baleary');
    expect(regionFromText(es, 'Malagaaa')).toBeNull();
    expect(regionFromText(es, '')).toBeNull();
  });

  it('falls back to where the place is on the map', async () => {
    const shapes = (await loadRegionMap('ES'))!.shapes as RegionShape[];
    expect(regionAt(shapes, -16.25, 28.46)).toBe('kanary'); // Santa Cruz de Tenerife
    expect(regionAt(shapes, -4.42, 36.72)).toBe('andaluzja'); // Malaga, on the coast
    expect(regionAt(shapes, 2.17, 41.39)).toBe('katalonia');
    expect(regionAt(shapes, -30, 40)).toBeNull();
    expect(tripRegionId({ region: 'Costa Adeje', lat: 28.08, lon: -16.73 }, es, shapes)).toBe('kanary');
    expect(tripRegionId({ region: 'Costa Adeje', lat: null, lon: null }, es, shapes)).toBeNull();
  });

  it('knows which countries have regions', () => {
    expect(hasRegions('ES')).toBe(true);
    expect(hasRegions('PL')).toBe(true);
    expect(hasRegions('MT')).toBe(false);
    expect(regionsOf('US').every((r) => r.area)).toBe(true);
    for (const iso of ['TH', 'VN', 'ID', 'PH', 'MY', 'KH']) expect(regionsOf(iso).every((r) => r.area && r.days === '14'), iso).toBe(true);
  });

  it('places South-East Asian trips in their two-week area', async () => {
    expect(regionFromText(regionsOf('TH'), 'Ko Samui')).toBe('zatoka');
    expect(regionFromText(regionsOf('TH'), 'Phuket i Krabi')).toBe('andamany');
    expect(regionFromText(regionsOf('TH'), 'Chiang Mai')).toBe('bangkok-polnoc');
    expect(regionFromText(regionsOf('VN'), 'Hoi An')).toBe('srodek');
    expect(regionFromText(regionsOf('ID'), 'Gili Trawangan')).toBe('bali-lombok');
    expect(regionFromText(regionsOf('MY'), 'Kota Kinabalu')).toBe('borneo');
    expect(regionFromText(regionsOf('KH'), 'Siem Reap')).toBe('angkor');
    const th = (await loadRegionMap('TH'))!.shapes as RegionShape[];
    expect(regionAt(th, 99.84, 10.1)).toBe('zatoka'); // Ko Tao: the island itself is missing from the boundaries
    expect(regionAt(th, 102.0, 16.4)).toBeNull(); // Khon Kaen, Isan: in no area
    const ph = (await loadRegionMap('PH'))!.shapes as RegionShape[];
    expect(regionAt(ph, 119.41, 11.2)).toBe('palawan'); // El Nido
  });

  it('splits Central Europe and the Balkans', async () => {
    expect(regionFromText(regionsOf('PL'), 'Zakopane')).toBe('krakow');
    expect(regionFromText(regionsOf('SI'), 'Bled')).toBe('alpy');
    expect(regionFromText(regionsOf('HU'), 'Balaton')).toBe('balaton');
    const at = async (iso: string, lon: number, lat: number, toleranceKm?: number) =>
      regionAt((await loadRegionMap(iso))!.shapes as RegionShape[], lon, lat, toleranceKm);
    expect(await at('PL', 18.65, 54.35)).toBe('pomorze'); // Gdańsk
    expect(await at('CZ', 14.32, 48.81)).toBe('poludnie'); // Český Krumlov
    expect(await at('BA', 17.81, 43.34)).toBe('hercegowina'); // Mostar
    expect(await at('AL', 20.0, 39.77)).toBe('riwiera'); // Ksamil
    expect(await at('MD', 29.63, 46.84, 0)).toBeNull(); // Tiraspol: Transnistria is left out
    expect(await at('LT', 21.0, 55.3)).toBe('wybrzeze'); // Nida
  });

  it('splits Japan, Korea, Taiwan, Turkey and Arabia', async () => {
    expect(regionFromText(regionsOf('JP'), 'Kioto i Nara')).toBe('kansai');
    expect(regionFromText(regionsOf('TR'), 'Kapadocja')).toBe('kapadocja');
    expect(regionFromText(regionsOf('KR'), 'Jeju')).toBe('jeju');
    const at = async (iso: string, lon: number, lat: number, toleranceKm?: number) =>
      regionAt((await loadRegionMap(iso))!.shapes as RegionShape[], lon, lat, toleranceKm);
    expect(await at('JP', 141.35, 43.06)).toBe('hokkaido'); // Sapporo
    expect(await at('JP', 127.68, 26.21)).toBe('okinawa'); // Naha
    expect(await at('TR', 28.98, 41.01)).toBe('stambul');
    expect(await at('TW', 121.62, 24.16)).toBe('wschod'); // Taroko
    expect(await at('TW', 118.32, 24.44, 0)).toBeNull(); // Kinmen is left out
    expect(await at('AE', 55.27, 25.2)).toBe('dubaj');
    expect(await at('OM', 56.25, 26.18)).toBe('musandam'); // Khasab
  });

  it('splits Canada, Australia, New Zealand, Latin America and Namibia', async () => {
    expect(regionsOf('CA').every((r) => r.area && r.days === '14')).toBe(true);
    expect(regionsOf('AU').every((r) => r.area && r.days === '14')).toBe(true);
    expect(regionFromText(regionsOf('CA'), 'Banff i Jasper')).toBe('zachod');
    expect(regionFromText(regionsOf('AU'), 'Uluru')).toBe('centrum');
    expect(regionFromText(regionsOf('NZ'), 'Queenstown')).toBe('otago');
    const at = async (iso: string, lon: number, lat: number, toleranceKm?: number) =>
      regionAt((await loadRegionMap(iso))!.shapes as RegionShape[], lon, lat, toleranceKm);
    expect(await at('AU', 145.77, -16.92)).toBe('queensland'); // Cairns
    expect(await at('AU', 147.33, -42.88)).toBe('melbourne'); // Hobart, Tasmania
    expect(await at('AU', 159.08, -31.55, 0)).toBeNull(); // Lord Howe Island is left out
    expect(await at('CL', -109.35, -27.11, 0)).toBeNull(); // Easter Island: too far for the Santiago region
    expect(await at('CL', -72.99, -50.94)).toBe('patagonia'); // Torres del Paine
    expect(await at('NA', 15.29, -24.73)).toBe('pustynia'); // Sossusvlei
  });
});

describe('card outline', () => {
  const w = world();
  const parts = (iso: string) => mainland(countryShape(w, iso)!).geometry.coordinates;
  const hasPartNear = (iso: string, lon: number, lat: number) =>
    parts(iso).some((poly) => poly[0].some((p) => geoDistance([lon, lat], p as [number, number]) * 6371 < 80));

  it('leaves out far islands but keeps nearby ones', () => {
    expect(hasPartNear('ES', 2.9, 39.6)).toBe(true); // Majorca
    expect(hasPartNear('ES', -16.5, 28.3)).toBe(false); // Tenerife
    expect(hasPartNear('PT', -16.9, 32.7)).toBe(false); // Madeira
    expect(hasPartNear('GR', 25.1, 35.2)).toBe(true); // Crete
    expect(hasPartNear('US', -155.5, 19.6)).toBe(false); // Hawaii
  });
});

describe('month ranges', () => {
  it('writes best months in Roman numerals', () => {
    expect(monthsText([4, 5, 6, 9, 10])).toBe('IV-VI, IX-X');
    expect(monthsText([1, 2, 3, 4, 11, 12])).toBe('XI-IV');
    expect(monthsText([7])).toBe('VII');
    expect(monthsText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe('cały rok');
  });
});
