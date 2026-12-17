import { useEffect } from 'preact/hooks';
import { requestPersistentStorage } from './lib/db';
import { route } from './lib/router';
import { watchSeenTypes } from './lib/profile';
import { loaded, loadStore } from './lib/store';
import { BadgesView } from './views/BadgesView';
import { CollectionEditView, CollectionView } from './views/CollectionView';
import { CollectionsView } from './views/CollectionsView';
import { CountriesView } from './views/CountriesView';
import { CountryView } from './views/CountryView';
import { DetailsView } from './views/DetailsView';
import { DiscoverView } from './views/DiscoverView';
import { FlightView } from './views/FlightView';
import { MapView } from './views/MapView';
import { PassportView } from './views/PassportView';
import { ProfileView } from './views/ProfileView';
import { RegionView } from './views/RegionView';
import { ReplayView } from './views/ReplayView';
import { SettingsView } from './views/SettingsView';
import { StatsView } from './views/StatsView';
import { TripView } from './views/TripView';

export function App() {
  useEffect(() => {
    void loadStore();
    watchSeenTypes();
    void requestPersistentStorage();
  }, []);
  if (!loaded.value) return <div class="splash">TRAVELEO</div>;
  return <Screen />;
}

function Screen() {
  const r = route.value;
  switch (r.name) {
    case 'map':
      return <MapView />;
    case 'country':
      return <CountryView key={r.iso} iso={r.iso} />;
    case 'details':
      return <DetailsView key={r.iso} iso={r.iso} />;
    case 'region':
      return <RegionView key={`${r.iso}/${r.id}`} iso={r.iso} id={r.id} />;
    case 'countries':
      return <CountriesView />;
    case 'passport':
      return <PassportView />;
    case 'trip':
      return <TripView key={`${r.id}-${r.iso}-${r.region ?? ''}`} id={r.id} iso={r.iso} region={r.region ?? null} />;
    case 'flight':
      return <FlightView key={r.id} id={r.id} fresh={r.fresh} />;
    case 'stats':
      return <StatsView />;
    case 'collections':
      return <CollectionsView />;
    case 'collection':
      return <CollectionView id={r.id} />;
    case 'collectionEdit':
      return <CollectionEditView key={r.id ?? 'new'} id={r.id} />;
    case 'badges':
      return <BadgesView />;
    case 'replay':
      return <ReplayView />;
    case 'discover':
      return <DiscoverView />;
    case 'profile':
      return <ProfileView />;
    case 'settings':
      return <SettingsView />;
  }
}
