import { useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { flagUrl, searchCountries } from '../lib/countries';
import { COUNTRY_FORMS, plural } from '../lib/format';
import { hrefs } from '../lib/router';
import { myScore } from '../lib/profile';
import { statuses, visited, wished } from '../lib/store';

type Filter = 'all' | 'visited' | 'wish' | 'left';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'visited', label: 'Byłem' },
  { id: 'wish', label: 'Chcę' },
  { id: 'left', label: 'Reszta' },
];

export function CountriesView() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  void statuses.value;
  const v = visited.value;
  const w = wished.value;
  const list = searchCountries(query).filter((c) =>
    filter === 'visited' ? v.has(c.iso) : filter === 'wish' ? w.has(c.iso) : filter === 'left' ? !v.has(c.iso) && !w.has(c.iso) : true,
  );
  return (
    <div class="screen paper">
      <header class="navy-head">
        <a class="pill" href={hrefs.map()}>
          <Icon name="back" size={20} stroke={2} />
          Mapa
        </a>
        <div class="head-title">
          <span class="kicker">Wszystkie kraje świata</span>
          <h1 class="display">Znajdź kraj</h1>
        </div>
        <div class="search-box">
          <Icon name="search" size={20} stroke={2} />
          <input
            class="input"
            type="search"
            placeholder="Kraj albo stolica"
            aria-label="Szukaj kraju"
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
        </div>
        <div class="segmented light" role="group" aria-label="Filtr">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </header>
      <div class="count-line">
        {list.length} {plural(list.length, COUNTRY_FORMS)}
      </div>
      <div class="country-list">
        {list.map((c) => (
          <a key={c.iso} class="country-row" href={hrefs.country(c.iso)}>
            <img src={flagUrl(c.iso)} alt="" loading="lazy" />
            <span class="names">
              <b>{c.name}</b>
              <span>{c.capitalPl}</span>
            </span>
            {v.has(c.iso) ? (
              <i class="dot" style={{ background: 'var(--visited)' }} title="Odwiedzony" />
            ) : w.has(c.iso) ? (
              <i class="dot" style={{ background: 'var(--wish)' }} title="Chcę jechać" />
            ) : null}
            <span class="score">{myScore(c)}/10</span>
          </a>
        ))}
      </div>
      <TabBar active="map" />
    </div>
  );
}
