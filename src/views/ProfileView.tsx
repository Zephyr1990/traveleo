import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { COUNTRIES, country } from '../lib/countries';
import { decimal, plural } from '../lib/format';
import { biggestShifts, MAX_SHIFT, MIN_RATINGS, profile, profileOn, setProfileOn } from '../lib/profile';
import { hrefs } from '../lib/router';
import { isOwnScore, statuses, trips, visited, wished } from '../lib/store';

const RATING_FORMS: [string, string, string] = ['Twojej oceny', 'Twoich ocen', 'Twoich ocen'];
const TRIP_OF_FORMS: [string, string, string] = ['wyjazdu', 'wyjazdów', 'wyjazdów'];
const COUNTRY_ACC: [string, string, string] = ['kraj', 'kraje', 'krajów'];

/** "+0,9" or "−0,4". */
function signed(v: number): string {
  return `${v >= 0 ? '+' : '−'}${decimal(Math.abs(v), 1)}`;
}

/** Route `#/profile`: what the traveler profile has learned and what it changes. */
export function ProfileView() {
  void statuses.value;
  const p = profile.value;
  const on = profileOn.value;
  const nTrips = trips.value.length;
  const top = p.weights.slice(0, 6);
  const scale = Math.max(0.3, ...top.map((w) => Math.abs(w.value)));
  const changes = biggestShifts.value.slice(0, 6);
  const missing = Math.max(0, MIN_RATINGS - p.ratings);
  // Countries the user knows (visited) or wants (wish list) tell the profile the most.
  const suggest = !p.active
    ? COUNTRIES.filter((c) => !isOwnScore(c.iso) && (visited.value.has(c.iso) || wished.value.has(c.iso)))
        .sort((a, b) => Number(visited.value.has(b.iso)) - Number(visited.value.has(a.iso)) || a.name.localeCompare(b.name, 'pl'))
        .slice(0, 6)
    : [];

  return (
    <div class="screen passport profile">
      <header class="navy-head double">
        <a class="back-link" href={hrefs.passport()}>
          <Icon name="back" size={18} stroke={2} />
          Paszport
        </a>
        <div class="head-title">
          <span class="kicker">Traveleo · Profil</span>
          <h1 class="display" style={{ fontSize: '36px' }}>
            Twój profil podróżnika
          </h1>
        </div>
        <span class="head-sub">
          Uczy się z {p.ratings} {plural(p.ratings, RATING_FORMS)} i {nTrips} {plural(nTrips, TRIP_OF_FORMS)}
        </span>
      </header>

      <div class="profile-toggle">
        <span>
          <b id="profile-on-label">Dopasowuj oceny do mnie</b>
          <span>Wyłącz, żeby widzieć same oceny Claude’a</span>
        </span>
        <button type="button" class="switch" role="switch" aria-checked={on} aria-labelledby="profile-on-label" onClick={() => setProfileOn(!on)}>
          <i />
        </button>
      </div>

      {!p.active && (
        <section class="profile-block">
          <h2 class="section-line">Jeszcze się uczy</h2>
          <div class="profile-card start">
            <p>
              Oceń jeszcze <b>{missing}</b> {plural(missing, COUNTRY_ACC)} („Zmień moją ocenę” na karcie kraju), a profil zacznie działać.
            </p>
            {suggest.length > 0 && (
              <>
                <span class="mono-label">Najwięcej powiedzą mu kraje, które znasz albo chcesz zobaczyć</span>
                <div class="marked-only">
                  {suggest.map((c) => (
                    <a key={c.iso} href={hrefs.country(c.iso)}>
                      {c.name}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {p.active && (
        <>
          <section class="profile-block">
            <h2 class="section-line">Co lubisz, a czego nie</h2>
            <div class="profile-card">
              {top.length === 0 && <p class="muted">Na razie Twoje oceny są bardzo zbliżone do ocen Claude’a, więc profil niczego nie zmienia.</p>}
              {top.map((w) => {
                const width = (Math.abs(w.value) / scale) * 50;
                return (
                  <div key={w.id} class="trait">
                    <span>{w.label}</span>
                    <div class="trait-bar" aria-hidden="true">
                      <i />
                      <span class={w.value > 0 ? 'up' : 'down'} style={w.value > 0 ? { left: '50%', width: `${width}%` } : { right: '50%', width: `${width}%` }} />
                    </div>
                    <b class={w.value > 0 ? 'up' : 'down'}>{signed(w.value)}</b>
                  </div>
                );
              })}
              {top.length > 0 && (
                <div class="trait trait-legend" aria-hidden="true">
                  <span />
                  <div>
                    <span>obniża</span>
                    <span>podnosi</span>
                  </div>
                  <span />
                </div>
              )}
            </div>
          </section>

          <section class="profile-block">
            <h2 class="section-line">Największe zmiany</h2>
            <div class="profile-card list">
              {changes.length === 0 && <p class="muted">Żadna ocena się nie zmienia.</p>}
              {changes.map((s) => (
                <a key={s.iso} class="change-row" href={hrefs.country(s.iso)}>
                  <b>{country(s.iso)?.name ?? s.iso}</b>
                  <span class="was">Claude {s.from} →</span>
                  <span class="to">{s.to}</span>
                  <span class={s.delta > 0 ? 'delta up' : 'delta down'}>
                    {s.delta > 0 ? '+' : '−'}
                    {Math.abs(s.delta)}
                  </span>
                </a>
              ))}
            </div>
          </section>
        </>
      )}

      <p class="profile-foot">
        Twoja własna ocena zawsze wygrywa. Profil zmienia ocenę Claude’a najwyżej o {MAX_SHIFT} punkty i działa od {MIN_RATINGS} Twoich ocen. Liczby to wynik prostego
        modelu na Twoich ocenach, nie pewna prognoza.
      </p>
      <TabBar active="passport" />
    </div>
  );
}
