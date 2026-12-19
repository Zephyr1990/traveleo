import { geoContains, geoMercator, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useWorld } from '../components/CountryOutline';
import { BackupBanner } from '../components/BackupReminder';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { country, COUNTRIES, COUNTRY_COUNT } from '../lib/countries';
import { COUNTRY_FORMS, plural } from '../lib/format';
import { hrefs, navigate } from '../lib/router';
import { hasRegions, loadRegionMap, regionKey, regionsOf } from '../lib/regions';
import { trips, visited, wished } from '../lib/store';
import { visitedRegions } from '../lib/tripRegions';
import { countryShape, mainland, type Shape } from '../lib/world';

/** Map units: the world is W wide at zoom 1. */
const W = 1000;
const projection = geoMercator()
  .scale(W / (2 * Math.PI))
  .translate([W / 2, 0]);
projection.translate([W / 2, -projection([0, 84])![1]]);
const H = projection([0, -60])![1];
const path = geoPath(projection).digits(3);

interface MapShape {
  iso: string | null;
  d: string;
  bounds: [[number, number], [number, number]];
  feature: Shape;
}

let shapeCache: { world: Shape[]; shapes: MapShape[] } | null = null;

function mapShapes(world: Shape[]): MapShape[] {
  if (shapeCache?.world === world) return shapeCache.shapes;
  const shapes = world.map((s) => ({ iso: s.properties.iso, d: path(s) ?? '', bounds: path.bounds(s), feature: s }));
  shapeCache = { world, shapes };
  return shapes;
}

const mainBounds = new Map<string, [[number, number], [number, number]]>();

function countryBounds(world: Shape[], iso: string): [[number, number], [number, number]] | null {
  if (!mainBounds.has(iso)) {
    const shape = countryShape(world, iso);
    if (!shape) return null;
    mainBounds.set(iso, path.bounds(mainland(shape)));
  }
  return mainBounds.get(iso)!;
}

/** Small countries also get a dot, so they can be seen and tapped from far away. */
const TINY = COUNTRIES.filter((c) => c.area < 2600 || c.iso === 'TV').map((c) => {
  const [x, y] = projection([c.capLon, c.capLat])!;
  return { iso: c.iso, x, y };
});

/** Where the map was left, so coming back from a card does not reset it. */
let saved: { t: ZoomTransform; zoomOut: boolean } | null = null;
const HINT_KEY = 'traveleo.mapHintSeen';
const MODE_KEY = 'traveleo.mapMode';

/** Whole countries, or only the regions with a trip (countries without regions in the app stay whole). */
type MapMode = 'countries' | 'regions';

function savedMode(): MapMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'regions' ? 'regions' : 'countries';
  } catch {
    return 'countries';
  }
}

function saveMode(mode: MapMode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Private mode: the choice lasts until the app closes.
  }
}

interface RegionPath {
  key: string;
  iso: string;
  id: string;
  d: string;
}

const regionPathCache = new Map<string, RegionPath[]>();

/** Region outlines of one country in map units; computed once per country. */
async function regionPaths(iso: string): Promise<RegionPath[]> {
  const hit = regionPathCache.get(iso);
  if (hit) return hit;
  const map = await loadRegionMap(iso).catch(() => null);
  const known = new Set(regionsOf(iso).map((r) => r.id));
  const out = (map?.shapes ?? [])
    .filter((s) => known.has(s.properties.id))
    .map((s) => ({ key: regionKey(iso, s.properties.id), iso, id: s.properties.id, d: path(s) ?? '' }));
  regionPathCache.set(iso, out);
  return out;
}

function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function markHintSeen() {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    // Private mode: the hint just stays.
  }
}

export function MapView() {
  const world = useWorld();
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const overlayRef = useRef<SVGGElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const [showHint] = useState(() => !hintSeen());
  const [mode, setMode] = useState<MapMode>(savedMode);
  const [regionShapes, setRegionShapes] = useState<RegionPath[]>([]);
  const vr = visitedRegions.value;
  const v = visited.value;
  const w = wished.value;
  const shapes = useMemo(() => (world ? mapShapes(world) : null), [world]);

  const pins = useMemo(() => {
    const seen = new Set<string>();
    return trips.value
      .filter((t) => t.lat != null && t.lon != null)
      .flatMap((t) => {
        const key = `${t.lat!.toFixed(2)},${t.lon!.toFixed(2)}`;
        if (seen.has(key)) return [];
        seen.add(key);
        const [x, y] = projection([t.lon!, t.lat!])!;
        return [{ key, x, y, label: t.region || country(t.iso)?.name || t.iso }];
      });
  }, [trips.value]);

  // Countries split into regions in the app: in region mode they are drawn region by region.
  const regionIsos = useMemo(() => [...v].filter(hasRegions).sort(), [v]);
  useEffect(() => {
    if (mode !== 'regions' || !regionIsos.length) {
      setRegionShapes([]);
      return;
    }
    let live = true;
    void Promise.all(regionIsos.map(regionPaths)).then((all) => live && setRegionShapes(all.flat()));
    return () => {
      live = false;
    };
  }, [mode, regionIsos.join(',')]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!shapes || !world || !svgEl) return;
    const svg = select(svgEl);
    const size = () => ({ vw: svgEl.clientWidth || window.innerWidth, vh: svgEl.clientHeight || window.innerHeight });
    let frame = 0;
    let startK = 1;

    const widthOf = new Map<string, number>();
    for (const s of shapes) if (s.iso) widthOf.set(s.iso, Math.max(widthOf.get(s.iso) ?? 0, s.bounds[1][0] - s.bounds[0][0]));

    function placeOverlay(t: ZoomTransform) {
      const layer = overlayRef.current;
      if (!layer) return;
      for (const el of Array.from(layer.children) as SVGGElement[]) {
        const x = Number(el.dataset.x);
        const y = Number(el.dataset.y);
        const iso = el.dataset.tiny;
        const hide = iso ? (widthOf.get(iso) ?? 0) * t.k > 14 : false;
        el.style.display = hide ? 'none' : '';
        if (!hide) el.setAttribute('transform', `translate(${(t.x + x * t.k).toFixed(1)},${(t.y + y * t.k).toFixed(1)})`);
        const label = el.querySelector('text');
        if (label) label.style.display = t.k > 6 ? '' : 'none';
      }
    }

    function centerIso(t: ZoomTransform): string | null {
      const { vw, vh } = size();
      const [bx, by] = t.invert([vw / 2, vh / 2]);
      const lonLat = projection.invert!([bx, by]);
      if (!lonLat) return null;
      for (const s of shapes!) {
        if (!s.iso) continue;
        const [[x0, y0], [x1, y1]] = s.bounds;
        if (bx < x0 || bx > x1 || by < y0 || by > y1) continue;
        if (geoContains(s.feature, lonLat)) return s.iso;
      }
      for (const m of TINY) {
        if (Math.hypot((m.x - bx) * t.k, (m.y - by) * t.k) < 14) return m.iso;
      }
      return null;
    }

    function updateLabel(t: ZoomTransform) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const iso = centerIso(t);
        if (labelRef.current) labelRef.current.textContent = iso ? (country(iso)?.name ?? '') : '';
      });
    }

    function maybeOpen(t: ZoomTransform) {
      const iso = centerIso(t);
      if (!iso) return;
      const b = countryBounds(world!, iso);
      if (!b) return;
      const { vw, vh } = size();
      const fill = Math.max(((b[1][0] - b[0][0]) * t.k) / vw, ((b[1][1] - b[0][1]) * t.k) / vh);
      if (fill >= 0.4) {
        saved = { t, zoomOut: true };
        markHintSeen();
        navigate(hrefs.country(iso));
      }
    }

    const { vw, vh } = size();
    const kMin = (vw / W) * 0.9;
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([kMin, 4000])
      .translateExtent([
        [-W * 0.15, -H * 0.2],
        [W * 1.15, H * 1.2],
      ])
      .on('start', (e: { transform: ZoomTransform }) => {
        startK = e.transform.k;
      })
      .on('zoom', (e: { transform: ZoomTransform }) => {
        gRef.current?.setAttribute('transform', e.transform.toString());
        placeOverlay(e.transform);
        updateLabel(e.transform);
      })
      .on('end', (e: { transform: ZoomTransform; sourceEvent: unknown }) => {
        saved = { t: e.transform, zoomOut: false };
        if (e.sourceEvent && e.transform.k > startK * 1.02) maybeOpen(e.transform);
      });
    svg.call(behavior).on('dblclick.zoom', null);

    let initial: ZoomTransform;
    if (saved) {
      const t = saved.t;
      if (saved.zoomOut) {
        const [cx, cy] = t.invert([vw / 2, vh / 2]);
        const k = Math.max(kMin, t.k / 1.8);
        initial = zoomIdentity.translate(vw / 2, vh / 2).scale(k).translate(-cx, -cy);
      } else {
        initial = t;
      }
    } else {
      const [px, py] = projection([17, 50])!;
      const k = vw / 150;
      initial = zoomIdentity.translate(vw / 2, vh / 2).scale(k).translate(-px, -py);
    }
    svg.call(behavior.transform, initial);
    return () => {
      cancelAnimationFrame(frame);
      svg.on('.zoom', null);
    };
  }, [shapes, world, pins]);

  function onTap(e: MouseEvent) {
    const regionEl = (e.target as Element).closest('[data-region]');
    if (regionEl) {
      markHintSeen();
      navigate(hrefs.region(regionEl.getAttribute('data-iso')!, regionEl.getAttribute('data-region')!));
      return;
    }
    const target = (e.target as Element).closest('[data-iso]');
    const iso = target?.getAttribute('data-iso');
    if (!iso) return;
    markHintSeen();
    navigate(hrefs.country(iso));
  }

  const count = v.size;
  const pct = Math.round((count / COUNTRY_COUNT) * 100);
  const split = mode === 'regions' ? new Set(regionShapes.map((r) => r.iso)) : null;
  const cls = (iso: string | null) =>
    !iso ? 'land territory' : split?.has(iso) ? 'land partial' : v.has(iso) ? 'land visited' : w.has(iso) ? 'land wish' : 'land';
  const regionCount = vr.size;
  const regionCountries = new Set([...vr].map((k) => k.slice(0, 2))).size;
  function changeMode(next: MapMode) {
    setMode(next);
    saveMode(next);
  }

  return (
    <div class="map-screen">
      <svg ref={svgRef} class="map-svg" role="img" aria-label="Mapa świata z odwiedzonymi krajami" onClick={onTap}>
        <g ref={gRef}>
          {shapes?.map((s, i) => (
            <path key={i} d={s.d} class={cls(s.iso)} data-iso={s.iso ?? undefined} />
          ))}
          {regionShapes.map((r) => (
            <path key={r.key} d={r.d} class={vr.has(r.key) ? 'region visited' : 'region'} data-iso={r.iso} data-region={r.id} />
          ))}
        </g>
        <g ref={overlayRef}>
          {shapes &&
            TINY.map((m) => (
              <g key={m.iso} data-x={m.x} data-y={m.y} data-tiny={m.iso}>
                <circle r="6" fill="transparent" stroke="none" data-iso={m.iso} />
                <circle r="3.5" class={cls(m.iso).replace('land', 'tiny')} data-iso={m.iso} />
              </g>
            ))}
          {shapes &&
            pins.map((p) => (
              <g key={p.key} data-x={p.x} data-y={p.y}>
                <circle r="5" class="pin" />
                <text class="pin-label" x="9" y="4">
                  {p.label.toUpperCase()}
                </text>
              </g>
            ))}
        </g>
      </svg>
      {!shapes && <div class="map-loading">ŁADUJĘ MAPĘ…</div>}
      {shapes && (
        <>
          <div class="reticle" aria-hidden="true" />
          <div class="reticle-label" ref={labelRef} aria-live="polite" />
        </>
      )}

      <div class="map-top">
        <div class="head-row" style={{ alignItems: 'center' }}>
          <span class="brand">
            <span style={{ color: 'var(--wish)', display: 'flex' }}>
              <Icon name="plane" size={26} />
            </span>
            TRAVELEO
          </span>
          <a class="icon-btn" href={hrefs.countries()} aria-label="Szukaj kraju">
            <Icon name="search" size={20} stroke={2} />
          </a>
        </div>
        <a class="ticket-bar" href={hrefs.stats()}>
          {mode === 'countries' ? (
            <>
              <div>
                <span class="mono-label">Odwiedzone</span>
                <span class="num">
                  {count} <small>/ {COUNTRY_COUNT} {plural(COUNTRY_COUNT, COUNTRY_FORMS)}</small>
                </span>
              </div>
              <div class="right">
                <span class="mono-label">Świat</span>
                <span class="num" style={{ color: 'var(--stamp)' }}>
                  {pct}%
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span class="mono-label">Odwiedzone regiony</span>
                <span class="num">
                  {regionCount}
                </span>
              </div>
              <div class="right">
                <span class="mono-label">W krajach</span>
                <span class="num" style={{ color: 'var(--stamp)' }}>
                  {regionCountries}
                </span>
              </div>
            </>
          )}
        </a>
        <div class="map-mode" role="group" aria-label="Co zaznaczać na mapie">
          <button type="button" aria-pressed={mode === 'countries'} onClick={() => changeMode('countries')}>
            Całe kraje
          </button>
          <button type="button" aria-pressed={mode === 'regions'} onClick={() => changeMode('regions')}>
            Regiony
          </button>
        </div>
        <div class="legend">
          <span>
            <i class="dot" style={{ background: 'var(--visited)' }} />
            {mode === 'regions' ? 'Odwiedzone regiony' : 'Odwiedzone'}
          </span>
          {mode === 'regions' && (
            <span>
              <i class="dot" style={{ background: 'var(--partial)' }} />
              Reszta kraju
            </span>
          )}
          <span>
            <i class="dot" style={{ background: 'var(--wish)' }} />
            Chcę jechać
          </span>
          <span>
            <i class="dot" style={{ background: 'var(--paper)', border: '2px solid var(--ink)' }} />
            Moje miasta
          </span>
        </div>
      </div>

      {showHint && shapes && (
        <a class="map-hint" href={hrefs.countries()}>
          <span style={{ color: 'var(--stamp)', display: 'flex' }}>
            <Icon name="expand" size={32} stroke={1.7} />
          </span>
          <span style={{ flex: 1 }}>
            <b>Przybliż kraj, by otworzyć kartę</b>
            <span>Rozsuń palce na mapie albo dotknij kraju</span>
          </span>
          <Icon name="next" size={18} stroke={2} />
        </a>
      )}
      {!(showHint && shapes) && <BackupBanner />}
      <TabBar active="map" />
    </div>
  );
}
