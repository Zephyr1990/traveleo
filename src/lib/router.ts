import { signal } from '@preact/signals';

export type Route =
  | { name: 'map' }
  | { name: 'country'; iso: string }
  | { name: 'details'; iso: string }
  | { name: 'region'; iso: string; id: string }
  | { name: 'countries' }
  | { name: 'passport' }
  | { name: 'trip'; id: string | null; iso: string | null; region?: string }
  | { name: 'flight'; id: string; fresh: boolean }
  | { name: 'stats' }
  | { name: 'collections' }
  | { name: 'collection'; id: string }
  | { name: 'collectionEdit'; id: string | null }
  | { name: 'badges' }
  | { name: 'replay' }
  | { name: 'discover' }
  | { name: 'profile' }
  | { name: 'settings' };

const ISO = /^[A-Z]{2}$/;

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'country': {
      const iso = (parts[1] ?? '').toUpperCase();
      if (!ISO.test(iso)) return { name: 'map' };
      if (parts[2] === 'info') return { name: 'details', iso };
      if (parts[2] === 'region' && parts[3]) return { name: 'region', iso, id: parts[3] };
      return { name: 'country', iso };
    }
    case 'countries':
      return { name: 'countries' };
    case 'passport':
      return { name: 'passport' };
    case 'trip':
      if (parts[1] === 'new') {
        const iso = (parts[2] ?? '').toUpperCase();
        if (!ISO.test(iso)) return { name: 'trip', id: null, iso: null };
        return parts[3] ? { name: 'trip', id: null, iso, region: parts[3] } : { name: 'trip', id: null, iso };
      }
      return parts[1] ? { name: 'trip', id: parts[1], iso: null } : { name: 'trip', id: null, iso: null };
    case 'flight':
      return parts[1] ? { name: 'flight', id: parts[1], fresh: parts[2] === 'new' } : { name: 'passport' };
    case 'stats':
      return { name: 'stats' };
    case 'collections':
      if (parts[1] === 'new') return { name: 'collectionEdit', id: null };
      if (parts[1] && parts[2] === 'edit') return { name: 'collectionEdit', id: parts[1] };
      if (parts[1]) return { name: 'collection', id: parts[1] };
      return { name: 'collections' };
    case 'badges':
      return { name: 'badges' };
    case 'replay':
      return { name: 'replay' };
    case 'discover':
      return { name: 'discover' };
    case 'profile':
      return { name: 'profile' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'map' };
  }
}

export const hrefs = {
  map: () => '#/',
  country: (iso: string) => `#/country/${iso}`,
  details: (iso: string) => `#/country/${iso}/info`,
  region: (iso: string, id: string) => `#/country/${iso}/region/${encodeURIComponent(id)}`,
  countries: () => '#/countries',
  passport: () => '#/passport',
  newTrip: (iso?: string, region?: string) => (iso ? `#/trip/new/${iso}${region ? `/${encodeURIComponent(region)}` : ''}` : '#/trip/new'),
  trip: (id: string) => `#/trip/${encodeURIComponent(id)}`,
  /** `fresh`: right after the trip was added (the header says so). */
  flight: (id: string, fresh = false) => `#/flight/${encodeURIComponent(id)}${fresh ? '/new' : ''}`,
  stats: () => '#/stats',
  collections: () => '#/collections',
  collection: (id: string) => `#/collections/${encodeURIComponent(id)}`,
  collectionEdit: (id: string) => `#/collections/${encodeURIComponent(id)}/edit`,
  collectionNew: () => '#/collections/new',
  badges: () => '#/badges',
  replay: () => '#/replay',
  discover: () => '#/discover',
  profile: () => '#/profile',
  settings: () => '#/settings',
};

const hasWindow = typeof window !== 'undefined';

export const route = signal<Route>(parseHash(hasWindow ? window.location.hash : ''));

if (hasWindow) {
  window.addEventListener('hashchange', () => {
    route.value = parseHash(window.location.hash);
    window.scrollTo(0, 0);
  });
}

export function navigate(hash: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace) {
    history.replaceState(null, '', hash);
    route.value = parseHash(hash);
    window.scrollTo(0, 0);
  } else {
    window.location.hash = hash;
  }
}
