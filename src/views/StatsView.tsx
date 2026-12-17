import { useMemo } from 'preact/hooks';
import { Flaps } from '../components/Flaps';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { evaluateBadges } from '../lib/badges';
import { country, COUNTRY_COUNT } from '../lib/countries';
import { COUNTRY_FORMS, decimal, plural, thousands } from '../lib/format';
import { hrefs } from '../lib/router';
import { REGIONS } from '../lib/regions';
import { tripRegions, visitedRegions } from '../lib/tripRegions';
import { continentRows, distanceStats, lastTrip } from '../lib/stats';
import { myScore } from '../lib/profile';
import { markedOnly, nextGoals, seen, statuses, trips, visited } from '../lib/store';

const SHORT: Record<string, string> = {
  'Ameryka Północna': 'AMERYKA PN.',
  'Ameryka Południowa': 'AMERYKA PD.',
};

function boardName(name: string, width = 11): string {
  const up = (SHORT[name] ?? name)
    .replace(/Południow\p{L}*/u, 'Płd.')
    .replace(/Północn\p{L}*/u, 'Płn.')
    .replace(/Demokratyczna Republika/u, 'DR')
    .toUpperCase();
  return up.length > width ? `${up.slice(0, width - 1)}.` : up;
}

export function StatsView() {
  const v = visited.value;
  const list = trips.value;
  void statuses.value;
  const dist = distanceStats(list);
  const rows = continentRows(v);
  const marked = markedOnly.value;
  const regionMap = tripRegions.value;
  const badges = useMemo(() => evaluateBadges({ trips: list, markedOnly: marked, tripRegions: regionMap }), [list, marked, regionMap]);
  const earned = badges.filter((b) => b.done).length;
  const goals = [...nextGoals.value].sort((a, b) => myScore(b) - myScore(a)).slice(0, 5);
  const last = lastTrip(list);
  const years = list.map((t) => Number(t.from.slice(0, 4)));
  const pct = Math.round((v.size / COUNTRY_COUNT) * 100);
  const lastCountry = last ? country(last.iso) : undefined;
  const regionCount = visitedRegions.value.size;
  const seenCount = Object.keys(seen.value).length;
  const complete = badges.find((b) => b.def.id === 'country-complete')?.have ?? 0;

  return (
    <div class="screen board">
      <div class="board-head">
        <div class="head-title">
          <span class="kicker">Tablica odlotów · statystyki</span>
          <h1 class="display" style={{ fontSize: '36px' }}>
            Twój świat
          </h1>
        </div>
        <a class="icon-btn" href={hrefs.settings()} aria-label="Ustawienia i kopia zapasowa" style={{ background: 'var(--board-2)' }}>
          <Icon name="gear" size={20} />
        </a>
      </div>

      <div style={{ padding: '16px 16px 0', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span class="mono-label" style={{ color: 'var(--board-muted)' }}>
            Kraje odwiedzone
          </span>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px' }}>
            <Flaps text={String(v.size).padStart(3, '0')} big />
            <span style={{ font: '600 20px var(--mono)', color: 'var(--board-muted)', marginLeft: '6px' }}>/{COUNTRY_COUNT}</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
          <span class="mono-label" style={{ color: 'var(--board-muted)' }}>
            Świata
          </span>
          <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: '64px', lineHeight: 0.9, color: 'var(--visited)' }}>{pct}%</span>
        </div>
      </div>

      <section class="board-section" aria-label="Kontynenty">
        <div class="board-cols">
          <span>KONTYNENT</span>
          <span style={{ marginLeft: 'auto', width: '84px' }}>KRAJE</span>
          <span style={{ width: '58px', textAlign: 'right' }}>STATUS</span>
        </div>
        {rows.map((r) => {
          const done = r.visited === r.total;
          const status = done ? 'KOMPLET' : r.visited >= 3 ? 'W TOKU' : r.visited > 0 ? 'START' : 'CZEKA';
          const color = done ? 'var(--wish)' : r.visited >= 3 ? '#7FD49B' : r.visited > 0 ? 'var(--wish)' : 'var(--board-muted)';
          return (
            <div key={r.id} class="board-row">
              <Flaps text={boardName(r.name)} width={11} />
              <span style={{ marginLeft: 'auto', width: '84px', display: 'flex' }}>
                <Flaps text={`${String(r.visited).padStart(2, '0')}/${r.total}`} width={5} />
              </span>
              <span class="status" style={{ color, marginLeft: 0 }}>
                {status}
              </span>
            </div>
          );
        })}
      </section>

      <section class="board-section">
        <div class="board-cols">
          <span>DYSTANS (TAM I Z POWROTEM, W LINII PROSTEJ)</span>
        </div>
        <div class="board-tiles">
          <div class="board-tile">
            <span class="l">W POWIETRZU</span>
            <b>{thousands(dist.totalKm)}</b>
            <span>km</span>
          </div>
          <div class="board-tile">
            <span class="l">NAJDALEJ</span>
            <b>{dist.farthest ? thousands(dist.farthest.km) : '0'}</b>
            <span>km{dist.farthest ? ` · ${dist.farthest.label}` : ''}</span>
          </div>
          <div class="board-tile">
            <span class="l">DOOKOŁA ZIEMI</span>
            <b>{decimal(dist.laps, 2)}×</b>
            <span>okrążenia</span>
          </div>
        </div>
        <div class="board-links">
          <a href={hrefs.collections()}>
            <Icon name="trophy" size={24} />
            <span>
              <b>Kolekcje</b>
              <small>
                i plakietki {earned}/{badges.length}
              </small>
            </span>
          </a>
          <a class="hot" href={hrefs.replay()}>
            <Icon name="play" size={22} />
            <span>
              <b>Podróż w czasie</b>
              <small>{years.length ? `${Math.min(...years)} → ${Math.max(...years)}` : 'dodaj podróże'}</small>
            </span>
          </a>
        </div>
      </section>

      <section class="board-section" aria-label="Regiony i atrakcje">
        <div class="board-cols">
          <span>NA MIEJSCU</span>
        </div>
        <div class="board-tiles">
          <div class="board-tile">
            <span class="l">REGIONY</span>
            <b>{regionCount}</b>
            <span>z {REGIONS.length} w aplikacji</span>
          </div>
          <div class="board-tile">
            <span class="l">ATRAKCJE</span>
            <b>{seenCount}</b>
            <span>widziane</span>
          </div>
          <div class="board-tile">
            <span class="l">NA WYLOT</span>
            <b>{complete}</b>
            <span>{plural(complete, COUNTRY_FORMS)} ze wszystkimi regionami</span>
          </div>
        </div>
      </section>

      <section class="board-section" aria-label="Następne cele">
        <div class="board-cols">
          <span>NASTĘPNE CELE</span>
          <span>OCENA</span>
        </div>
        {goals.length === 0 && (
          <span style={{ fontSize: '13px', color: 'var(--board-muted)', padding: '6px 0' }}>
            Oznacz kraje przyciskiem „Chcę jechać”, a pojawią się tutaj.
          </span>
        )}
        {goals.map((c) => (
          <a key={c.iso} class="board-row" href={hrefs.country(c.iso)}>
            <Flaps text={boardName(c.name)} width={11} />
            <span style={{ marginLeft: 'auto', font: '600 16px var(--mono)' }}>{myScore(c)}/10</span>
          </a>
        ))}
      </section>

      <div class="board-note">
        <span>Ostatni wyjazd</span>
        <span>{last && lastCountry ? `${lastCountry.name}${last.region ? `, ${last.region}` : ''} · ${last.from.slice(5, 7)}.${last.from.slice(0, 4)}` : 'jeszcze żadnego'}</span>
      </div>
      <TabBar active="stats" />
    </div>
  );
}
