import { useEffect, useState } from 'preact/hooks';
import { CountryOutline } from '../components/CountryOutline';
import { Icon } from '../components/Icon';
import { AttractionList, RegionTiles, seenCount, usePlaces } from '../components/Places';
import { dateRange } from '../components/Stamp';
import { TabBar } from '../components/TabBar';
import { country, subregionPl } from '../lib/countries';
import { currencyName, offsetMinutes } from '../lib/facts';
import { signedPercent } from '../lib/format';
import { countryAttractions } from '../lib/places';
import { loadRegionMap, regionsOf, regionWord, type RegionMap } from '../lib/regions';
import { hrefs } from '../lib/router';
import { myScore, shiftOf } from '../lib/profile';
import { isOwnScore, scoreOf, setScore, setStatus, statusOf, statuses, tripsOf, visited } from '../lib/store';
import { visitedRegions } from '../lib/tripRegions';
import type { Country } from '../lib/types';

export function verdict(score: number): string {
  if (score >= 9) return 'JEDŹ!';
  if (score >= 7) return 'WARTO';
  if (score >= 5) return 'MOŻE';
  return 'ODPUŚĆ';
}

function utcText(c: Country): string {
  const m = offsetMinutes(c.tz, new Date());
  const h = m / 60;
  const text = Number.isInteger(h) ? String(Math.abs(h)) : `${Math.trunc(Math.abs(h))}:${String(Math.abs(m) % 60).padStart(2, '0')}`;
  return m === 0 ? 'UTC' : `UTC${m > 0 ? '+' : '−'}${text}`;
}

function NumbeoLink({ c }: { c: Country }) {
  const href = `https://www.numbeo.com/cost-of-living/compare_countries_result.jsp?country1=Poland&country2=${encodeURIComponent(c.nameEn).replace(/%20/g, '+')}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      szacunek · porównaj na Numbeo
    </a>
  );
}

/** Region boundaries of a country, once loaded. */
export function useRegionMap(iso: string): RegionMap | null {
  const [map, setMap] = useState<RegionMap | null>(null);
  useEffect(() => {
    let live = true;
    loadRegionMap(iso)
      .then((m) => live && setMap(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [iso]);
  return map;
}

export function CountryView({ iso }: { iso: string }) {
  const c = country(iso);
  const [picking, setPicking] = useState(false);
  const places = usePlaces(iso);
  const regionMap = useRegionMap(iso);
  if (!c) {
    return (
      <div class="screen paper">
        <div class="empty">
          Nie znam takiego kraju.
          <a class="btn outline" href={hrefs.map()}>
            Wróć do mapy
          </a>
        </div>
        <TabBar active="map" />
      </div>
    );
  }
  void statuses.value;
  const status = statusOf(c.iso);
  const isVisited = visited.value.has(c.iso);
  /** The user's own score, else Claude's: what the picker edits. */
  const picked = scoreOf(c);
  const own = isOwnScore(c.iso);
  const shift = own ? null : shiftOf(c.iso);
  const score = myScore(c);
  const myTrips = tripsOf(c.iso);
  const cur = c.currencies[0];
  const cost = c.cost;
  const fillLeft = cost >= 0 ? 50 : Math.max(0, 50 + cost / 2);
  const fillWidth = Math.min(50, Math.abs(cost) / 2);
  const long = c.name.length > 14;
  const regions = regionsOf(c.iso);
  const visitedR = visitedRegions.value;
  const word = regionWord(c.iso);
  const sights = places ? countryAttractions(places, regions.length > 0) : [];
  const beenRegions = regions.filter((r) => visitedR.has(r.key)).length;

  return (
    <div class="country-screen">
      <div class="country-top">
        <a class="pill solid" href={hrefs.map()}>
          <Icon name="back" size={20} stroke={2} />
          Świat
        </a>
        <span class="code-tag">
          {c.iso} · {subregionPl(c)}
        </span>
      </div>
      <div class="country-name">
        <h1 class={long ? 'display long' : 'display'}>{c.name}</h1>
        <span class="country-sub">
          Stolica {c.capitalPl}
          {cur ? ` · waluta ${currencyName(cur.code)} (${cur.code})` : ''} · {utcText(c)}
        </span>
      </div>
      <div class="outline-wrap">
        <CountryOutline country={c} regions={regionMap ? { map: regionMap, regions, visited: visitedR } : null} />
        {isVisited && <span class="visited-stamp">ODWIEDZONY</span>}
      </div>
      <div class={regions.length > 0 ? 'outline-foot with-hint' : 'outline-foot'}>
        {regions.length > 0 && <span class="outline-hint">Stuknij numer, żeby otworzyć {word.one}</span>}
        <a class="info-link" href={hrefs.details(c.iso)}>
          Przed wyjazdem: 16 info
          <Icon name="next" size={18} stroke={2} />
        </a>
      </div>

      <section class="ticket" aria-label="Karta kraju">
        <div class="ticket-head">
          <div
            class={score <= 4 ? 'score-stamp low' : 'score-stamp'}
            aria-label={shift ? `Ocena dla Ciebie ${score} na 10, Claude ${shift.from}` : `Ocena ${score} na 10`}
          >
            <b>
              {score}
              <small>/10</small>
            </b>
            <span class={shift ? 'for-you' : undefined}>{shift ? 'DLA CIEBIE' : verdict(score)}</span>
          </div>
          <div class="ticket-why">
            <span class="mono-label">Czy pojechać{own ? ' · Twoja ocena' : ''}</span>
            <p>{c.why}</p>
            <button class="link-btn" type="button" onClick={() => setPicking(!picking)} aria-expanded={picking}>
              {picking ? 'Gotowe' : 'Zmień moją ocenę'}
            </button>
          </div>
        </div>
        {picking && (
          <div class="score-picker">
            <div class="grid" role="group" aria-label="Twoja ocena">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} type="button" aria-pressed={picked === n} onClick={() => void setScore(c.iso, n === c.score ? null : n)}>
                  {n}
                </button>
              ))}
            </div>
            {own && (
              <button class="link-btn" type="button" onClick={() => void setScore(c.iso, null)}>
                Przywróć ocenę aplikacji ({c.score}/10)
              </button>
            )}
          </div>
        )}

        {shift && (
          <a class="profile-note" href={hrefs.profile()}>
            <span class="was">Claude {shift.from} →</span>
            <span class={shift.delta > 0 ? 'delta up' : 'delta down'}>
              {shift.delta > 0 ? '+' : '−'}
              {Math.abs(shift.delta)}
            </span>
            <span class="why">{shift.reason}</span>
            <Icon name="next" size={18} stroke={2} />
          </a>
        )}

        <div class="perforation" />

        <div class="ticket-section">
          <div class="cost-row">
            <span class="mono-label">Koszty życia vs Polska</span>
            <b>{c.iso === 'PL' ? 'DOM' : signedPercent(cost)}</b>
          </div>
          <div class="cost-bar" aria-hidden="true">
            <span class={cost < 0 ? 'fill cheaper' : 'fill'} style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }} />
            <span class="home" />
          </div>
          <div class="cost-scale">
            <span>taniej</span>
            <span>| Polska</span>
            <NumbeoLink c={c} />
          </div>
        </div>

        <div class="ticket-section">
          <span class="mono-label">Co zjeść</span>
          <div class="dishes">
            {c.dishes.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
        </div>

        {sights.length > 0 && (
          <>
            <div class="ticket-rule" />
            <div class="ticket-head-row">
              <h2 class="ticket-h">Warto zobaczyć</h2>
              <span class="ticket-count">
                {seenCount(sights)} z {sights.length} widziane
              </span>
            </div>
            <AttractionList list={sights} showRegion={regions.length > 0} />
          </>
        )}

        {regions.length > 0 && (
          <>
            <div class="ticket-rule" />
            <div class="ticket-head-row">
              <h2 class="ticket-h">{word.many}</h2>
              <span class="ticket-count">
                {beenRegions} z {regions.length} odwiedzone
              </span>
            </div>
            <RegionTiles regions={regions} visited={visitedR} />
          </>
        )}

        {myTrips.length > 0 && (
          <div class="ticket-section">
            <span class="mono-label">Twoje podróże</span>
            <div class="my-trips">
              {myTrips.map((t) => (
                <a key={t.id} href={hrefs.trip(t.id)}>
                  <span>{t.region || c.name}</span>
                  <span>
                    {dateRange(t)}.{t.from.slice(0, 4)}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        {isVisited ? (
          <div class="ticket-actions" style={{ gridTemplateColumns: '1fr' }}>
            <a class="btn primary" href={hrefs.newTrip(c.iso)}>
              <Icon name="plus" size={18} stroke={2.2} />
              Dodaj podróż do tego kraju
            </a>
            {myTrips.length === 0 && (
              <button class="link-btn" type="button" style={{ justifySelf: 'center' }} onClick={() => void setStatus(c.iso, null)}>
                Usuń oznaczenie „odwiedzony”
              </button>
            )}
          </div>
        ) : (
          <div class="ticket-actions">
            <button
              class="btn wish"
              type="button"
              aria-pressed={status === 'wish'}
              onClick={() => void setStatus(c.iso, status === 'wish' ? null : 'wish')}
            >
              <Icon name="star" size={18} />
              {status === 'wish' ? 'Na liście ✓' : 'Chcę jechać'}
            </button>
            <a class="btn outline" href={hrefs.newTrip(c.iso)}>
              <Icon name="plus" size={18} stroke={2.2} />
              Byłem tu
            </a>
          </div>
        )}
      </section>
      <TabBar active="map" />
    </div>
  );
}
