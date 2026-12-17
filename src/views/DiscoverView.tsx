import { useState } from 'preact/hooks';
import { TabBar } from '../components/TabBar';
import { MONTHS_SHORT } from '../lib/dates';
import { defaultFilters, findDestinations, TOGGLES, type FinderFilters } from '../lib/finder';
import { hours, plural } from '../lib/format';
import { hrefs } from '../lib/router';
import { scoreOf, statuses, visited } from '../lib/store';

let remembered: FinderFilters | null = null;

export function DiscoverView() {
  const [f, setF] = useState<FinderFilters>(() => remembered ?? defaultFilters());
  const update = (next: FinderFilters) => {
    remembered = next;
    setF(next);
  };
  const s = statuses.value;
  const results = findDestinations(f, (c) => scoreOf(c, s), visited.value);
  const n = results.length;

  return (
    <div class="screen paper" style={{ paddingBottom: 0 }}>
      <header class="navy-head">
        <div class="head-title">
          <span class="kicker">Wyszukiwarka kierunków</span>
          <h1 class="display">Dokąd dalej?</h1>
        </div>
      </header>

      <div class="filters">
        <div class="group">
          <span class="mono-label">Czystość i komfort (Twoja skala)</span>
          <div class="segmented" role="group" aria-label="Minimalna ocena">
            {([7, 8, 9, 10] as const).map((v) => (
              <button key={v} type="button" aria-pressed={f.min === v} onClick={() => update({ ...f, min: v })}>
                {v === 10 ? '10' : `${v}+`}
              </button>
            ))}
          </div>
        </div>
        <div class="group">
          <span class="mono-label">Kiedy chcesz jechać</span>
          <div class="hscroll" role="group" aria-label="Miesiąc">
            <button class="chip" type="button" aria-pressed={f.month === 0} onClick={() => update({ ...f, month: 0 })}>
              Kiedykolwiek
            </button>
            {MONTHS_SHORT.map((m, i) => (
              <button key={m} class="chip" type="button" aria-pressed={f.month === i + 1} onClick={() => update({ ...f, month: i + 1 })}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div class="group">
          <span class="mono-label">Lot z Polski</span>
          <div class="segmented" role="group" aria-label="Czas lotu">
            {(
              [
                [4, 'do 4 h'],
                [8, 'do 8 h'],
                [99, 'dowolny'],
              ] as const
            ).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={f.flight === v} onClick={() => update({ ...f, flight: v })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div class="group">
          <span class="mono-label">Warunki</span>
          <div class="wrap-chips">
            {TOGGLES.map((t) => (
              <button
                key={t.id}
                class="chip"
                type="button"
                aria-pressed={f.toggles[t.id]}
                onClick={() => update({ ...f, toggles: { ...f.toggles, [t.id]: !f.toggles[t.id] } })}
              >
                {f.toggles[t.id] ? '✓ ' : ''}
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <section class="results" aria-label="Proponowane kierunki" style={{ paddingBottom: 'calc(var(--tabbar-h) + 24px)' }}>
        <div class="results-head">
          <b>
            {n} {plural(n, ['KIERUNEK', 'KIERUNKI', 'KIERUNKÓW'])}
          </b>
          <span>WG TWOJEJ OCENY</span>
        </div>
        {n === 0 && <span style={{ color: 'var(--pale)', fontSize: '14px', padding: '12px 4px' }}>Nic nie pasuje. Poluzuj któryś warunek.</span>}
        {results.map((r) => (
          <a key={r.country.iso} class="result" href={hrefs.country(r.country.iso)}>
            <span class="sc">
              <b>{r.score}</b>
              <small>/10</small>
            </span>
            <span class="body">
              <span class="top">
                <b>{r.country.name}</b>
                <span>✈ {hours(r.hours)}</span>
              </span>
              <span class="why">{r.why}</span>
            </span>
          </a>
        ))}
      </section>
      <TabBar active="discover" />
    </div>
  );
}
