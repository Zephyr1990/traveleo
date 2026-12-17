// Builds src/data/regions/<ISO>.json: travel regions dissolved from Natural Earth admin-1 units.
// Usage: node scripts/build-regions.mjs <path to ne_10m_admin_1_states_provinces.geojson>
// The source (public domain, ~40 MB) is at
// https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { geoArea, geoCentroid, geoDistance } from 'd3-geo';
import { topology } from 'topojson-server';
import { feature, merge } from 'topojson-client';
import { presimplify, simplify, sphericalTriangleArea, filter, filterWeight } from 'topojson-simplify';

const src = process.argv[2];
if (!src) {
  console.error('Usage: node scripts/build-regions.mjs <ne_10m_admin_1_states_provinces.geojson>');
  process.exit(1);
}

/** Countries split into trip areas: only units named in regions.txt belong to an area. */
export const AREA_COUNTRIES = new Set(['US', 'CA', 'AU', 'TH', 'VN', 'ID', 'PH', 'MY', 'KH']);
const EARTH_KM = 6371;
const FALLBACK_KM = 800;

const lines = (await readFile('src/data/curated/regions.txt', 'utf8')).split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const byCountry = new Map();
for (const line of lines) {
  const f = line.split('|');
  const [iso, id, , , , , , units] = f;
  if (!byCountry.has(iso)) byCountry.set(iso, []);
  byCountry.get(iso).push({ id, selectors: units.split('+').map((s) => s.trim()).filter(Boolean) });
}

const ne = JSON.parse(await readFile(src, 'utf8'));
await mkdir('src/data/regions', { recursive: true });

const fc = (features) => ({ type: 'FeatureCollection', features });
let failed = false;

const HOP_KM = 300;
/**
 * Drops far-flung islands from a unit (Easter Island from Valparaíso, Ogasawara from Tokyo), which would
 * otherwise shrink the region on its card. A part stays when it lies within HOP_KM of the unit's largest
 * part or of another part that stays, so chains of islands (Azores, Hawaii) are kept whole.
 */
function withoutFarParts(f) {
  if (f.geometry.type !== 'MultiPolygon' || f.geometry.coordinates.length < 2) return f;
  const parts = f.geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
  const areas = parts.map((p) => geoArea(p));
  const main = areas.indexOf(Math.max(...areas));
  const ring = parts[main].coordinates[0];
  const step = Math.max(1, Math.floor(ring.length / 2000));
  const mainPoints = ring.filter((_, i) => i % step === 0);
  const centroids = parts.map((p) => geoCentroid(p));
  const near = (a, b) => geoDistance(a, b) * EARTH_KM <= HOP_KM;
  const kept = new Set([main]);
  const queue = [];
  centroids.forEach((c, i) => {
    if (i !== main && mainPoints.some((pt) => near(c, pt))) {
      kept.add(i);
      queue.push(i);
    }
  });
  while (queue.length) {
    const from = centroids[queue.pop()];
    centroids.forEach((c, i) => {
      if (!kept.has(i) && near(c, from)) {
        kept.add(i);
        queue.push(i);
      }
    });
  }
  if (kept.size === parts.length) return f;
  console.log(`${f.properties.iso_a2}: ${f.properties.name} without ${parts.length - kept.size} far part(s)`);
  const coordinates = f.geometry.coordinates.filter((_, i) => kept.has(i));
  return { ...f, geometry: { type: 'MultiPolygon', coordinates } };
}

for (const [iso, regions] of byCountry) {
  const units = ne.features.filter((f) => f.properties.iso_a2 === iso).map(withoutFarParts);
  if (!units.length) throw new Error(`${iso}: no admin-1 units`);
  const owner = new Map(); // unit index -> region id
  const matches = (sel, f) =>
    sel.startsWith('r:') ? f.properties.region === sel.slice(2) : f.properties.iso_3166_2 === sel || f.properties.adm1_code === sel;
  for (const r of regions) {
    for (const sel of r.selectors) {
      const hit = units.map((f, i) => (matches(sel, f) ? i : -1)).filter((i) => i >= 0);
      if (!hit.length) {
        console.error(`${iso}/${r.id}: selector "${sel}" matches no unit`);
        failed = true;
      }
      for (const i of hit) {
        const prev = owner.get(i);
        if (prev && prev !== r.id) {
          console.error(`${iso}: ${units[i].properties.name} is in both ${prev} and ${r.id}`);
          failed = true;
        }
        owner.set(i, r.id);
      }
    }
  }
  const real = regions.filter((r) => r.id !== '-');
  const seeds = new Map(
    real.map((r) => [r.id, geoCentroid(fc(units.filter((_, i) => owner.get(i) === r.id)))]),
  );
  units.forEach((f, i) => {
    if (owner.has(i)) return;
    if (AREA_COUNTRIES.has(iso)) return;
    const c = geoCentroid(f);
    let best = null;
    let bestKm = Infinity;
    for (const [id, s] of seeds) {
      const km = geoDistance(c, s) * EARTH_KM;
      if (km < bestKm) [best, bestKm] = [id, km];
    }
    if (best && bestKm < FALLBACK_KM) {
      owner.set(i, best);
      console.log(`${iso}: ${f.properties.name} -> ${best} (${Math.round(bestKm)} km)`);
    } else {
      console.log(`${iso}: ${f.properties.name} left out (${Math.round(bestKm)} km from any region)`);
    }
  });

  const topo = topology({ units: fc(units) }, 1e6);
  const geoms = topo.objects.units.geometries;
  const features = real.map((r) => ({
    type: 'Feature',
    properties: { id: r.id },
    geometry: merge(topo, geoms.filter((_, i) => owner.get(i) === r.id)),
  }));
  // Detail scales with the country's size: a big country is drawn smaller on the card.
  const areaKm2 = features.reduce((s, f) => s + geoArea(f), 0) * EARTH_KM * EARTH_KM;
  const minWeight = 1.5e-7 * Math.max(1, areaKm2 / 500_000);
  let out = topology({ regions: fc(features) }, 1e5);
  out = presimplify(out, sphericalTriangleArea);
  // A closed ring (an island) would collapse to a point; keep three of its points so it stays a small shape.
  for (const arc of out.arcs) {
    const n = arc.length;
    if (n < 5 || arc[0][0] !== arc[n - 1][0] || arc[0][1] !== arc[n - 1][1]) continue;
    for (const k of [1, 2, 3]) arc[Math.round(((n - 1) * k) / 4)][2] = Infinity;
  }
  out = simplify(out, minWeight);
  // Small islands (Florida Keys, Greek islets) are kept: drop only specks far below the simplification threshold.
  // A thin island cut down to a few points can turn inside out (it would then cover the whole globe): drop it.
  const bigEnough = filterWeight(out, minWeight / 20, sphericalTriangleArea);
  const simplified = out;
  out = filter(out, (ring, interior) => {
    if (!bigEnough(ring, interior)) return false;
    if (interior) return true;
    const coords = feature(simplified, { type: 'Polygon', arcs: [ring] }).geometry.coordinates;
    return geoArea({ type: 'Polygon', coordinates: coords }) < 2 * Math.PI;
  });
  for (const g of out.objects.regions.geometries) g.properties = { id: g.properties.id };
  const text = JSON.stringify(out);
  await writeFile(`src/data/regions/${iso}.json`, text);
  console.log(`${iso}: ${real.length} regions, ${(text.length / 1024).toFixed(0)} KB`);
}
if (failed) process.exit(1);
