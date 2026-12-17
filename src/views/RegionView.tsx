import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { AttractionList, RouteList, seenCount, usePlaces } from '../components/Places';
import { RegionLocator, RegionOutline, type Pin } from '../components/RegionMaps';
import { Stamp } from '../components/Stamp';
import { TabBar } from '../components/TabBar';
import { capitalClimate, CLIMATE_YEARS } from '../lib/climate';
import { country, WARSAW } from '../lib/countries';
import { MONTH_LETTERS, monthsText } from '../lib/dates';
import { monthLook } from '../lib/facts';
import { hours, plural } from '../lib/format';
import { distanceKm, flightHours } from '../lib/geo';
import { regionAttractions, routeLength } from '../lib/places';
import { labelPoint, region as regionByKey, regionKey, regionsOf } from '../lib/regions';
import { hrefs } from '../lib/router';
import { regionScoreOf, regionScores, seen, setRegionScore } from '../lib/store';
import { tripsInRegion, visitedRegions } from '../lib/tripRegions';
import { useRegionMap, verdict } from './CountryView';

function daysText(days: string, route: { nights: number; days: number } | null): string {
  if (route) return `${route.days} dni · ${route.nights} ${plural(route.nights, ['noc', 'noce', 'nocy'])}`;
  return `${days} dni`;
}

export function RegionView({ iso, id }: { iso: string; id: string }) {
  const c = country(iso);
  const r = regionByKey(regionKey(iso, id));
  const map = useRegionMap(iso);
  const places = usePlaces(iso);
  const [picking, setPicking] = useState(false);
  const [climate, setClimate] = useState<number[] | null>(null);
  const shape = map?.shapes.find((s) => s.properties.id === id) ?? null;
  const center = useMemo(() => (shape ? labelPoint(shape) : null), [shape]);

  useEffect(() => {
    if (!r || !center) return;
    let live = true;
    capitalClimate(r.key, Number(center[1].toFixed(2)), Number(center[0].toFixed(2)))
      .then((t) => live && setClimate(t))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [r, center]);

  if (!c || !r) {
    return (
      <div class="screen paper">
        <div class="empty">
          Nie znam takiego regionu.
          <a class="btn outline" href={c ? hrefs.country(c.iso) : hrefs.map()}>
            Wróć
          </a>
        </div>
        <TabBar active="map" />
      </div>
    );
  }

  void regionScores.value;
  void seen.value;
  const all = regionsOf(iso);
  const score = regionScoreOf(r);
  const own = score !== r.score || regionScores.value[r.key] != null;
  const sights = places ? regionAttractions(places, id) : [];
  const stops = places?.routes.get(id) ?? [];
  const route = stops.length ? routeLength(stops) : null;
  const myTrips = tripsInRegion(r.key);
  const been = visitedRegions.value.has(r.key);
  const word = r.area ? 'Obszar' : 'Region';
  const km = center ? distanceKm(WARSAW, { lat: center[1], lon: center[0] }) : null;
  const look = monthLook(r, climate ?? Array<number>(12).fill(0));
  const legs = stops.filter((s) => s.nights > 0);
  const pins: Pin[] = route
    ? legs.map((s, i) => ({ n: i + 1, lat: s.lat, lon: s.lon, hot: i === 0, label: s.name }))
    : sights.map((a, i) => ({ n: i + 1, lat: a.lat, lon: a.lon, hot: !!seen.value[a.key], label: a.name }));

  return (
    <div class="country-screen">
      <div class="country-top">
        <a class="pill solid" href={hrefs.country(c.iso)}>
          <Icon name="back" size={20} stroke={2} />
          {c.name}
        </a>
        <span class="code-tag">
          {c.iso} · {word.toUpperCase()} {r.n}/{all.length}
        </span>
      </div>
      <div class="country-name">
        <h1 class={r.name.length > 14 ? 'display long' : 'display'}>{r.name}</h1>
        <span class="country-sub">{r.description}</span>
      </div>
      <div class="outline-wrap region-outline">
        {shape && <RegionOutline country={c} shape={shape} name={r.name} pins={pins} route={!!route} height={r.area ? 250 : 220} />}
        {been && <span class="visited-stamp">ODWIEDZONY</span>}
      </div>

      <section class="ticket" aria-label={`Karta: ${r.name}`}>
        <div class="ticket-head">
          <div class={score <= 4 ? 'score-stamp low' : 'score-stamp'} aria-label={`Ocena ${score} na 10`}>
            <b>
              {score}
              <small>/10</small>
            </b>
            <span>{verdict(score)}</span>
          </div>
          <div class="ticket-why">
            <span class="mono-label">Czy pojechać{own ? ' · Twoja ocena' : ''}</span>
            <p>{r.why}</p>
            <button class="link-btn" type="button" onClick={() => setPicking(!picking)} aria-expanded={picking}>
              {picking ? 'Gotowe' : 'Zmień moją ocenę'}
            </button>
          </div>
        </div>
        {picking && (
          <div class="score-picker">
            <div class="grid" role="group" aria-label="Twoja ocena regionu">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} type="button" aria-pressed={score === n} onClick={() => void setRegionScore(r.key, n === r.score ? null : n)}>
                  {n}
                </button>
              ))}
            </div>
            {own && (
              <button class="link-btn" type="button" onClick={() => void setRegionScore(r.key, null)}>
                Przywróć ocenę aplikacji ({r.score}/10)
              </button>
            )}
          </div>
        )}

        <div class="perforation" />

        <div class="region-facts">
          <div>
            <span class="mono-label">Najlepiej</span>
            <b>{monthsText(r.best)}</b>
          </div>
          <div>
            <span class="mono-label">{route ? 'Długość' : 'Ile dni'}</span>
            <b>{daysText(r.days, route)}</b>
          </div>
          <div>
            <span class="mono-label">Lot z Warszawy</span>
            <b>{km != null ? `${hours(flightHours(km))}${km > 4000 ? ', z przesiadką' : ''}` : '…'}</b>
          </div>
          <div>
            <span class="mono-label">Lotniska</span>
            <b>{r.airports.join(', ')}</b>
          </div>
          {shape && (
            <div class="region-where">
              <RegionLocator country={c} shape={shape} />
              <span class="mono-label">Gdzie to jest</span>
            </div>
          )}
        </div>

        <div class="ticket-section">
          <span class="mono-label">Najlepsze miesiące{climate ? ' i średnia temperatura' : ''}</span>
          <div class="months">
            {look.map((l, i) => (
              <div key={i}>
                <span class={`m ${r.best.includes(i + 1) ? 'best' : climate ? l : 'meh'}`}>{MONTH_LETTERS[i]}</span>
                <span class="t">{climate ? `${climate[i]}°` : ''}</span>
              </div>
            ))}
          </div>
          <span class="n">
            {climate ? `Średnie z lat ${CLIMATE_YEARS} (Open-Meteo) dla środka regionu.` : 'Temperatury pobiorą się, gdy będziesz online.'}
          </span>
        </div>

        {route && (
          <>
            <div class="ticket-rule" />
            <div class="ticket-head-row">
              <h2 class="ticket-h">Trasa na {route.days} dni</h2>
              <span class="ticket-count">propozycja</span>
            </div>
            <RouteList stops={stops} />
          </>
        )}

        {sights.length > 0 && (
          <>
            <div class="ticket-rule" />
            <div class="ticket-head-row">
              <h2 class="ticket-h">Warto zobaczyć</h2>
              <span class="ticket-count">
                {seenCount(sights)} z {sights.length} widziane
              </span>
            </div>
            <AttractionList list={sights} showRegion={false} />
          </>
        )}

        <div class="ticket-rule" />
        <div class="ticket-head-row">
          <h2 class="ticket-h">Twoje podróże tutaj</h2>
          {been && <span class="been-tag">✓ BYŁEŚ TU</span>}
        </div>
        {myTrips.length > 0 ? (
          <div class="region-stamps">
            {myTrips.map((t) => (
              <Stamp key={t.id} trip={t} href={hrefs.trip(t.id)} />
            ))}
          </div>
        ) : (
          <p class="ticket-note">Jeszcze tu nie byłeś. Podróż trafi tutaj, gdy wpiszesz miejsce z tego regionu.</p>
        )}

        <div class="ticket-actions" style={{ gridTemplateColumns: '1fr' }}>
          <a class="btn primary" href={hrefs.newTrip(c.iso, r.id)}>
            <Icon name="plus" size={18} stroke={2.2} />
            Dodaj podróż {r.area ? 'w ten obszar' : 'w ten region'}
          </a>
        </div>
      </section>
      <TabBar active="map" />
    </div>
  );
}
