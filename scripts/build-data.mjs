// Builds src/data/countries.json and public/flags/ from open data packages.
// Usage: npm run data   (run again after updating the data packages)
//
// Sources (all from npm, licences in the README):
// - world-countries (ODbL): names (with Polish), capital, region, currencies, languages
// - all-the-cities (GeoNames, CC BY 4.0): largest cities with population and coordinates, capital coordinates
// - city-timezones / countries-and-timezones: IANA time zone of the capital
// - emergency-numbers: police, ambulance, fire
// - flag-icons (MIT): flag SVGs
import { createRequire } from 'node:module';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const worldCountries = require('world-countries');
const cities = require('all-the-cities');
const cityTimezones = require('city-timezones');
const ct = require('countries-and-timezones');

const EXTRA = new Set(['VA', 'PS', 'XK', 'TW']);
const TZ_FALLBACK = { XK: 'Europe/Belgrade' };
// Fixes for Polish names that world-countries gets wrong or that are rarely used.
const NAME_FIX = {
  CM: 'Kamerun',
  CI: 'Wybrzeże Kości Słoniowej',
  SS: 'Sudan Południowy',
  SZ: 'Eswatini',
  GB: 'Wielka Brytania',
  CD: 'Demokratyczna Republika Konga',
};
// Countries the emergency-numbers package does not list. [Unverified] from general knowledge.
const EMERGENCY_FALLBACK = {
  XK: { police: '192', ambulance: '194', fire: '193' },
  VA: { police: '112', ambulance: '112', fire: '112' },
  PS: { police: '100', ambulance: '101', fire: '102' },
};
const selected = worldCountries.filter((c) => c.unMember || EXTRA.has(c.cca2));

// emergency-numbers ships its data as TypeScript; read the object literal out of it.
const metaSrc = (await import('node:fs')).readFileSync(require.resolve('emergency-numbers/metadata.ts'), 'utf8');
const body = metaSrc.slice(metaSrc.indexOf('= {') + 2);
const emergency = Function(`return (${body.slice(0, body.lastIndexOf('}') + 1)})`)();

function continentOf(c) {
  if (c.region === 'Europe') return 'EU';
  if (c.region === 'Africa') return 'AF';
  if (c.region === 'Asia') return 'AS';
  if (c.region === 'Oceania') return 'OC';
  if (c.region === 'Americas') return c.subregion === 'South America' ? 'SA' : 'NA';
  return 'AN';
}

const byCountry = new Map();
for (const city of cities) {
  if (!city.featureCode?.startsWith('PPL') || city.featureCode === 'PPLX' || city.featureCode === 'PPLH') continue;
  const list = byCountry.get(city.country) ?? [];
  list.push(city);
  byCountry.set(city.country, list);
}

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const out = [];
for (const c of selected) {
  const iso = c.cca2;
  const list = (byCountry.get(iso) ?? []).sort((a, b) => b.population - a.population);
  const capitalName = c.capital?.[0] ?? '';
  const capitalCity =
    list.find((x) => x.featureCode === 'PPLC') ??
    list.find((x) => x.name === capitalName || x.altName?.split(',').includes(capitalName));
  const tzHit = cityTimezones.lookupViaCity(capitalName).find((x) => x.iso2 === iso);
  const capLat = capitalCity ? capitalCity.loc.coordinates[1] : tzHit?.lat ?? c.latlng[0];
  const capLon = capitalCity ? capitalCity.loc.coordinates[0] : tzHit?.lng ?? c.latlng[1];
  // Time zone of the capital: exact name match, else the nearest listed city in the same country.
  const nearest = cityTimezones.cityMapping
    .filter((x) => x.iso2 === iso && x.timezone)
    .sort((a, b) => (a.lat - capLat) ** 2 + (a.lng - capLon) ** 2 - ((b.lat - capLat) ** 2 + (b.lng - capLon) ** 2))[0];
  const tz = tzHit?.timezone ?? nearest?.timezone ?? TZ_FALLBACK[iso] ?? ct.getCountry(iso)?.timezones?.[0] ?? 'UTC';
  const seen = new Set();
  const top = [];
  for (const x of list) {
    if (seen.has(x.name)) continue;
    seen.add(x.name);
    top.push({ name: x.name, pop: x.population, lat: round(x.loc.coordinates[1]), lon: round(x.loc.coordinates[0]) });
    if (top.length === 3) break;
  }
  const em = emergency[iso] ?? EMERGENCY_FALLBACK[iso];
  out.push({
    iso,
    iso3: c.cca3,
    n: c.ccn3 || null,
    name: NAME_FIX[iso] ?? c.translations.pol?.common ?? c.name.common,
    nameEn: c.name.common,
    official: c.translations.pol?.official ?? c.name.official,
    capital: capitalName,
    capLat: round(capLat),
    capLon: round(capLon),
    tz,
    continent: continentOf(c),
    subregion: c.subregion,
    currencies: Object.entries(c.currencies ?? {}).map(([code, v]) => ({ code, symbol: v.symbol ?? '' })),
    languages: Object.keys(c.languages ?? {}),
    lat: round(c.latlng[0]),
    lon: round(c.latlng[1]),
    area: c.area,
    landlocked: c.landlocked,
    cities: top,
    emergency: em ? { police: String(em.police ?? ''), ambulance: String(em.ambulance ?? ''), fire: String(em.fire ?? '') } : null,
  });
}
out.sort((a, b) => a.name.localeCompare(b.name, 'pl'));

await mkdir('src/data', { recursive: true });
await writeFile('src/data/countries.json', JSON.stringify(out));
await mkdir('public/flags', { recursive: true });
for (const c of out) {
  await copyFile(require.resolve(`flag-icons/flags/4x3/${c.iso.toLowerCase()}.svg`), `public/flags/${c.iso.toLowerCase()}.svg`);
}
const noCities = out.filter((c) => c.cities.length === 0).map((c) => c.iso);
const noEm = out.filter((c) => !c.emergency).map((c) => c.iso);
console.log(`countries: ${out.length}, without cities: ${noCities.join(' ') || '-'}, without emergency numbers: ${noEm.join(' ') || '-'}`);

// World map: Natural Earth 1:50m via world-atlas, with ISO alpha-2 ids.
// Shapes that are not one of our countries (territories) keep id null and stay non-interactive.
const atlas = JSON.parse(await readFile(require.resolve('world-atlas/countries-50m.json'), 'utf8'));
const byNumeric = new Map(out.filter((c) => c.n).map((c) => [c.n, c.iso]));
const BY_NAME = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY', 'Siachen Glacier': 'IN' };
const DROP = new Set(['Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.']);
const geoms = atlas.objects.countries.geometries
  .filter((g) => !DROP.has(g.properties.name))
  .map((g) => ({ ...g, id: BY_NAME[g.properties.name] ?? byNumeric.get(g.id) ?? null, properties: { name: g.properties.name } }));
atlas.objects.countries.geometries = geoms;
delete atlas.objects.land;
await writeFile('src/data/world.json', JSON.stringify(atlas));
const shaped = new Set(geoms.map((g) => g.id));
console.log(`map shapes: ${geoms.length}, countries without a shape: ${out.filter((c) => !shaped.has(c.iso)).map((c) => c.iso).join(' ') || '-'}`);
