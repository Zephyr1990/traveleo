import { BackupRow } from '../components/BackupReminder';
import { Icon } from '../components/Icon';
import { Stamp } from '../components/Stamp';
import { TabBar } from '../components/TabBar';
import { COUNTRIES, country } from '../lib/countries';
import { plural, TRIP_FORMS, COUNTRY_FORMS } from '../lib/format';
import { hrefs } from '../lib/router';
import { MIN_RATINGS, profile, profileOn } from '../lib/profile';
import { tripsByYear } from '../lib/stats';
import { statuses, trips, visited } from '../lib/store';

export function PassportView() {
  const list = trips.value;
  const years = tripsByYear(list);
  const tripCountries = new Set(list.map((t) => t.iso));
  void statuses.value;
  const markedOnly = COUNTRIES.filter((c) => visited.value.has(c.iso) && !tripCountries.has(c.iso));
  const first = years.length ? years[years.length - 1].year : null;
  return (
    <div class="screen passport">
      <header class="navy-head double">
        <div class="head-row">
          <div class="head-title">
            <span class="kicker">Traveleo · Paszport</span>
            <h1 class="display" style={{ fontSize: '40px' }}>
              Moje podróże
            </h1>
          </div>
          <a class="btn primary" href={hrefs.newTrip()} style={{ borderRadius: '22px', minHeight: '44px' }}>
            <Icon name="plus" size={18} stroke={2.4} />
            Dodaj
          </a>
        </div>
        <span class="head-sub">
          {list.length} {plural(list.length, TRIP_FORMS)} · {visited.value.size} {plural(visited.value.size, COUNTRY_FORMS)}
          {first ? ` · od ${first}` : ''}
        </span>
      </header>

      {list.length === 0 && (
        <div class="empty">
          <span>Paszport jest jeszcze pusty. Dodaj pierwszą podróż, a kraj zaświeci się na mapie.</span>
          <a class="btn primary" href={hrefs.newTrip()}>
            <Icon name="stamp" size={20} />
            Przybij pierwszą pieczątkę
          </a>
        </div>
      )}

      {years.map((y) => (
        <section key={y.year} class="year-block">
          <div class="year-line">
            <b>{y.year}</b>
            <i />
            <span>
              {y.trips.length} {plural(y.trips.length, TRIP_FORMS)}
            </span>
          </div>
          <div class="stamps">
            {y.trips.map((t) => (
              <div key={t.id} class="stamp-slot">
                <Stamp trip={t} href={hrefs.trip(t.id)} />
                <a class="fly-again" href={hrefs.flight(t.id)} aria-label={`Leć jeszcze raz: ${country(t.iso)?.name ?? t.iso}${t.region ? `, ${t.region}` : ''}`}>
                  <Icon name="plane" size={16} stroke={2} />
                </a>
              </div>
            ))}
          </div>
        </section>
      ))}

      {markedOnly.length > 0 && (
        <section class="year-block">
          <div class="year-line">
            <b style={{ fontSize: '18px' }}>BEZ DAT</b>
            <i />
            <span>dotknij, by dodać szczegóły</span>
          </div>
          <div class="marked-only">
            {markedOnly.map((c) => (
              <a key={c.iso} href={hrefs.newTrip(c.iso)}>
                {c.name}
              </a>
            ))}
          </div>
        </section>
      )}
      <ProfileRow />
      <BackupRow />
      <TabBar active="passport" />
    </div>
  );
}

function ProfileRow() {
  const p = profile.value;
  const left = Math.max(0, MIN_RATINGS - p.ratings);
  const note = !p.active ? `oceń jeszcze ${left} ${plural(left, COUNTRY_FORMS)}, a zacznie działać` : profileOn.value ? 'dopasowuje oceny do Ciebie' : 'wyłączony, widzisz oceny Claude’a';
  return (
    <a class="backup-row profile-row" href={hrefs.profile()}>
      <span>
        <b>Twój profil podróżnika</b>
        <span>{note}</span>
      </span>
      <Icon name="next" size={20} stroke={2} />
    </a>
  );
}
