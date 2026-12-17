import { useEffect, useState } from 'preact/hooks';
import { loadPlaces, mapsUrl, type Attraction, type Places, type RouteStop, wikiUrl } from '../lib/places';
import { region as regionByKey, regionKey, type Region } from '../lib/regions';
import { hrefs } from '../lib/router';
import { regionScoreOf, regionScores, seen, toggleSeen } from '../lib/store';
import { Icon } from './Icon';

/** Attractions and routes of a country, once loaded (null while loading). */
export function usePlaces(iso: string): Places | null {
  const [places, setPlaces] = useState<Places | null>(null);
  useEffect(() => {
    let live = true;
    loadPlaces(iso)
      .then((p) => live && setPlaces(p))
      .catch(() => live && setPlaces({ attractions: [], routes: new Map() }));
    return () => {
      live = false;
    };
  }, [iso]);
  return places;
}

export function seenCount(list: readonly Attraction[]): number {
  const s = seen.value;
  return list.filter((a) => s[a.key]).length;
}

/** "Warto zobaczyć": attractions with links and a "seen" tick. */
export function AttractionList({ list, showRegion }: { list: readonly Attraction[]; showRegion: boolean }) {
  const s = seen.value;
  return (
    <div class="sights">
      {list.map((a, i) => {
        const done = !!s[a.key];
        const r = showRegion && a.region ? regionByKey(regionKey(a.iso, a.region)) : undefined;
        return (
          <div key={a.key} class="sight">
            <span class={done ? 'sight-n done' : 'sight-n'}>{i + 1}</span>
            <div class="sight-body">
              <span class="sight-name">
                <Icon name={a.type} size={16} stroke={2} />
                {a.name}
              </span>
              <span class="sight-place">
                {a.place}
                {r && (
                  <>
                    {' · '}
                    <a href={hrefs.region(r.iso, r.id)}>{r.name}</a>
                  </>
                )}
              </span>
              <span class="sight-text">{a.description}</span>
              <span class="sight-links">
                <a href={wikiUrl(a)} target="_blank" rel="noopener noreferrer">
                  Wikipedia ↗
                </a>
                <a href={mapsUrl(a)} target="_blank" rel="noopener noreferrer">
                  Google Maps ↗
                </a>
              </span>
            </div>
            <button
              class={done ? 'seen-btn on' : 'seen-btn'}
              type="button"
              aria-pressed={done}
              aria-label={`Widziałem: ${a.name}`}
              onClick={() => void toggleSeen(a.key)}
            >
              <Icon name="check" size={20} stroke={2.4} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Region tiles on the country card: number, name, score and a "been there" mark. */
export function RegionTiles({ regions, visited }: { regions: readonly Region[]; visited: ReadonlySet<string> }) {
  void regionScores.value;
  return (
    <div class="region-tiles">
      {regions.map((r) => {
        const been = visited.has(r.key);
        return (
          <a key={r.key} class={been ? 'region-tile been' : 'region-tile'} href={hrefs.region(r.iso, r.id)}>
            <span class="rt-name">{r.name}</span>
            <span class="rt-meta">
              <span class="rt-score">{regionScoreOf(r)}/10</span>
              {been && <span class="rt-been">✓ BYŁEŚ</span>}
            </span>
            <span class="rt-n">{r.n}</span>
          </a>
        );
      })}
    </div>
  );
}

function nightsText(n: number): string {
  if (n === 1) return '1 noc';
  if (n >= 2 && n <= 4) return `${n} noce`;
  return `${n} nocy`;
}

/** A two-week route: stops with nights, ending with the flight home. */
export function RouteList({ stops }: { stops: readonly RouteStop[] }) {
  const nights = stops.reduce((s, x) => s + x.nights, 0);
  const end = stops.at(-1);
  const legs = end && end.nights === 0 ? stops.slice(0, -1) : stops;
  return (
    <ol class="route">
      {legs.map((s, i) => (
        <li key={`${s.name}-${i}`}>
          <span class={i === 0 ? 'route-n first' : 'route-n'}>{i + 1}</span>
          <span class="route-body">
            <b>{s.name}</b>
            {s.note && <span>{s.note}</span>}
          </span>
          <span class="route-nights">{nightsText(s.nights)}</span>
        </li>
      ))}
      <li class="route-end">
        <span class="route-n end">
          <Icon name="plane" size={14} stroke={1.6} />
        </span>
        <span class="route-body">
          <span>
            Dzień {nights + 1}: {end && end.nights === 0 ? `${end.name}, ${end.note || 'wylot'}` : 'wylot do domu'}
          </span>
        </span>
      </li>
    </ol>
  );
}
