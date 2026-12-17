import { hrefs } from '../lib/router';
import { Icon, type IconName } from './Icon';

export type Tab = 'map' | 'passport' | 'stats' | 'discover' | null;

const TABS: { id: Exclude<Tab, null>; label: string; href: string; icon: IconName }[] = [
  { id: 'map', label: 'Mapa', href: hrefs.map(), icon: 'globe' },
  { id: 'passport', label: 'Paszport', href: hrefs.passport(), icon: 'passport' },
  { id: 'stats', label: 'Statystyki', href: hrefs.stats(), icon: 'board' },
  { id: 'discover', label: 'Odkrywaj', href: hrefs.discover(), icon: 'compass' },
];

export function TabBar({ active }: { active: Tab }) {
  const tab = (t: (typeof TABS)[number]) => (
    <a key={t.id} class="tab" href={t.href} aria-current={t.id === active ? 'page' : undefined}>
      <Icon name={t.icon} />
      {t.label}
    </a>
  );
  return (
    <nav class="tabbar" aria-label="Nawigacja główna">
      {tab(TABS[0])}
      {tab(TABS[1])}
      <a class="tab-fab" href={hrefs.newTrip()} aria-label="Dodaj podróż">
        <span>
          <Icon name="plus" stroke={2.4} />
        </span>
      </a>
      {tab(TABS[2])}
      {tab(TABS[3])}
    </nav>
  );
}
