import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { allCollections, isComplete, type CollectionView } from '../lib/collections';
import { hrefs } from '../lib/router';
import { collections, scoreOf, statuses, visited } from '../lib/store';

export function useCollections(): CollectionView[] {
  const s = statuses.value;
  return allCollections(visited.value, (c) => scoreOf(c, s), collections.value);
}

export function SectionTabs({ active }: { active: 'collections' | 'badges' }) {
  return (
    <nav class="segmented light" aria-label="Kolekcje i plakietki">
      <a href={hrefs.collections()} aria-current={active === 'collections' ? 'page' : undefined}>
        Kolekcje
      </a>
      <a href={hrefs.badges()} aria-current={active === 'badges' ? 'page' : undefined}>
        Plakietki
      </a>
    </nav>
  );
}

const C = 2 * Math.PI * 36;

export function Ring({ got, all, ink }: { got: number; all: number; ink: string }) {
  const part = all ? Math.min(1, got / all) : 0;
  return (
    <div class="ring">
      <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r="36" fill="none" stroke="#EDE6D8" stroke-width="8" />
        {part > 0 && (
          <circle cx="42" cy="42" r="36" fill="none" stroke={ink} stroke-width="8" stroke-linecap="round" stroke-dasharray={`${(C * part).toFixed(1)} ${C.toFixed(1)}`} />
        )}
      </svg>
      <span style={{ borderColor: ink }}>
        <b>{got}</b>
        <small>/ {all}</small>
      </span>
    </div>
  );
}

export function CollectionsView() {
  const list = useCollections();
  const done = list.filter(isComplete).length;
  return (
    <div class="screen paper-2">
      <header class="navy-head double">
        <a class="pill" href={hrefs.stats()}>
          <Icon name="back" size={20} stroke={2} />
          Statystyki
        </a>
        <SectionTabs active="collections" />
        <div class="head-row">
          <div class="head-title">
            <span class="kicker">Listy krajów do zaliczenia</span>
            <h1 class="display">Kolekcje</h1>
          </div>
          <span class="head-sub">
            {done} z {list.length} ukończonych
          </span>
        </div>
      </header>
      <div class="rings">
        {list.map((c) => (
          <a key={c.id} class="ring-card" href={hrefs.collection(c.id)}>
            <Ring got={c.got} all={c.all} ink={c.ink} />
            <span class="name">{c.name}</span>
            <span class="hint">{c.hint}</span>
          </a>
        ))}
      </div>
      <a class="add-collection" href={hrefs.collectionNew()}>
        <Icon name="plus" size={20} stroke={2} />
        Własna kolekcja
      </a>
      <TabBar active="stats" />
    </div>
  );
}
