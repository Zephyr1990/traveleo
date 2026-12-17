import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { Stamp } from '../components/Stamp';
import { TabBar } from '../components/TabBar';
import { country, flagUrl, searchCountries } from '../lib/countries';
import { addDays, isDateKey, todayKey } from '../lib/dates';
import { geocodeRegion, type Place } from '../lib/geocode';
import { hasRegions, labelPoint, loadRegionMap, region as regionByKey, regionKey, regionsOf, regionWord, tripRegionId, type RegionMap } from '../lib/regions';
import { hrefs, navigate } from '../lib/router';
import { deleteTrip, saveTrip, setStatus, trips, visited } from '../lib/store';

type Lookup = { state: 'idle' } | { state: 'searching' } | { state: 'found'; place: Place } | { state: 'missing' };

/** Default trip length: the return date starts a week after arrival. */
const TRIP_DAYS = 7;

export function TripView({ id, iso: presetIso, region: presetRegion = null }: { id: string | null; iso: string | null; region?: string | null }) {
  const existing = id ? trips.value.find((t) => t.id === id) : undefined;
  const [iso, setIso] = useState<string | null>(existing?.iso ?? presetIso);
  const [query, setQuery] = useState(() => (existing ? country(existing.iso)?.name : presetIso ? country(presetIso)?.name : '') ?? '');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [region, setRegion] = useState(
    () => existing?.region ?? (presetIso && presetRegion ? (regionByKey(regionKey(presetIso, presetRegion))?.name ?? '') : ''),
  );
  const [regionMap, setRegionMap] = useState<RegionMap | null>(null);
  const [from, setFrom] = useState(existing?.from ?? todayKey());
  const [to, setTo] = useState(existing ? (existing.to ?? '') : addDays(todayKey(), TRIP_DAYS));
  // The return date follows the arrival date until it is picked by hand, so old trips need no scrolling.
  const toFollows = useRef(!existing);
  const [lookup, setLookup] = useState<Lookup>(() =>
    existing?.lat != null && existing.lon != null
      ? { state: 'found', place: { lat: existing.lat, lon: existing.lon, name: existing.region } }
      : { state: 'idle' },
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const request = useRef(0);
  const pending = useRef<Promise<Lookup> | null>(null);
  const initialKey = useRef(existing ? `${existing.iso}|${existing.region}` : '');

  function changeFrom(value: string) {
    setFrom(value);
    if (isDateKey(value) && (toFollows.current || !to)) {
      toFollows.current = true;
      setTo(addDays(value, TRIP_DAYS));
    }
  }

  function runLookup(isoNow: string | null, regionNow: string): Promise<Lookup> {
    const n = ++request.current;
    if (!isoNow || regionNow.trim().length < 2) {
      setLookup({ state: 'idle' });
      return Promise.resolve({ state: 'idle' });
    }
    setLookup({ state: 'searching' });
    const p = geocodeRegion(isoNow, regionNow).then((place): Lookup => {
      const result: Lookup = place ? { state: 'found', place } : { state: 'missing' };
      if (n === request.current) setLookup(result);
      return result;
    });
    pending.current = p;
    return p;
  }

  useEffect(() => {
    setRegionMap(null);
    if (!iso || !hasRegions(iso)) return;
    let live = true;
    loadRegionMap(iso)
      .then((m) => live && setRegionMap(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [iso]);

  useEffect(() => {
    if (`${iso}|${region}` === initialKey.current) return;
    const timer = setTimeout(() => void runLookup(iso, region), 900);
    return () => clearTimeout(timer);
  }, [iso, region]);

  if (id && !existing) {
    return (
      <div class="trip-screen">
        <div class="empty" style={{ color: 'var(--paper)' }}>
          Nie ma takiej podróży.
          <a class="btn primary" href={hrefs.passport()}>
            Paszport
          </a>
        </div>
        <TabBar active={null} />
      </div>
    );
  }

  const c = iso ? country(iso) : undefined;
  const suggestions = suggestOpen && query.trim() ? searchCountries(query).slice(0, 8) : [];
  const isNewCountry = c && !visited.value.has(c.iso);
  const regionList = c ? regionsOf(c.iso) : [];
  const found = lookup.state === 'found' ? lookup.place : null;
  const detected = regionList.length
    ? tripRegionId({ region, lat: found?.lat ?? null, lon: found?.lon ?? null }, regionList, regionMap?.shapes ?? null)
    : null;
  const detectedRegion = detected && regionMap ? regionList.find((r) => r.id === detected) : undefined;

  async function submit(e: Event) {
    e.preventDefault();
    setError('');
    if (!c) return setError('Wybierz kraj z listy.');
    if (!from) return setError('Podaj datę przylotu.');
    if (to && to < from) return setError('Powrót nie może być przed przylotem.');
    setSaving(true);
    try {
      let result = lookup;
      const unchanged = `${c.iso}|${region}` === initialKey.current;
      if (!unchanged && (lookup.state === 'searching' || lookup.state === 'idle') && region.trim().length >= 2) {
        result = await (lookup.state === 'searching' && pending.current ? pending.current : runLookup(c.iso, region));
      }
      let place: { lat: number; lon: number } | null = result.state === 'found' ? result.place : null;
      // Not found on the map, but the text names one of the app's regions: pin the middle of that region.
      if (!place && result.state === 'missing' && regionMap) {
        const id = tripRegionId({ region, lat: null, lon: null }, regionsOf(c.iso), null);
        const shape = id ? regionMap.shapes.find((x) => x.properties.id === id) : undefined;
        if (shape) {
          const [lon, lat] = labelPoint(shape);
          place = { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) };
        }
      }
      const saved = await saveTrip({ id, iso: c.iso, region, from, to: to || null, lat: place?.lat ?? null, lon: place?.lon ?? null });
      // A new trip flies there on the globe; the form is replaced, so Back skips it.
      if (existing) navigate(hrefs.passport());
      else navigate(hrefs.flight(saved.id, true), { replace: true });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!existing) return;
    if (!window.confirm('Usunąć tę podróż z paszportu?')) return;
    await deleteTrip(existing.id);
    navigate(hrefs.passport());
  }

  async function markOnly() {
    if (!c) return;
    await setStatus(c.iso, 'visited');
    navigate(hrefs.country(c.iso));
  }

  return (
    <div class="trip-screen">
      <div class="head-row" style={{ alignItems: 'center', color: 'var(--paper)', padding: '0 4px' }}>
        <div class="head-title">
          <span class="kicker">Karta wjazdu</span>
          <h1 class="display" style={{ fontSize: '36px' }}>
            {existing ? 'Edytuj podróż' : 'Nowa podróż'}
          </h1>
        </div>
        <a class="icon-btn" href={existing ? hrefs.passport() : c ? hrefs.country(c.iso) : hrefs.passport()} aria-label="Zamknij">
          <Icon name="close" size={20} stroke={2} />
        </a>
      </div>

      <div class="trip-card">
        <div class="form-head">
          <span>FORMULARZ TRV-01</span>
          <span style={{ color: 'var(--muted)' }}>Pola 1-3</span>
        </div>
        <form onSubmit={submit} noValidate>
          <div class="field" style={{ position: 'relative' }}>
            <label for="f-country">1 · KRAJ</label>
            <input
              id="f-country"
              class="input"
              style={{ fontWeight: 600 }}
              autoComplete="off"
              placeholder="Zacznij pisać, np. Hiszpania"
              value={query}
              onInput={(e) => {
                setQuery((e.target as HTMLInputElement).value);
                setIso(null);
                setSuggestOpen(true);
              }}
              onFocus={() => setSuggestOpen(true)}
              onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
            />
            {suggestions.length > 0 && (
              <div class="suggest" role="listbox" aria-label="Pasujące kraje">
                {suggestions.map((s) => (
                  <button
                    key={s.iso}
                    type="button"
                    role="option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setIso(s.iso);
                      setQuery(s.name);
                      setSuggestOpen(false);
                    }}
                  >
                    <img src={flagUrl(s.iso)} alt="" />
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div class="field">
            <label for="f-region">2 · REGION (WPISZ DOWOLNIE)</label>
            <input
              id="f-region"
              class="input"
              autoComplete="off"
              placeholder="np. Toskania, Teneryfa, Lizbona"
              value={region}
              onInput={(e) => setRegion((e.target as HTMLInputElement).value)}
            />
            {lookup.state === 'searching' && <span class="note-muted">Szukam na mapie…</span>}
            {lookup.state === 'found' && (
              <span class="note-ok">
                <Icon name="pin" size={14} stroke={2.2} />
                Znaleziono na mapie, pinezka trafi do „Moje miasta”
              </span>
            )}
            {lookup.state === 'missing' && detectedRegion && (
              <span class="note-ok">
                <Icon name="pin" size={14} stroke={2.2} />
                Nie znalazłem dokładnego miejsca, pinezka trafi na środek regionu: {detectedRegion.name}
              </span>
            )}
            {lookup.state === 'missing' && !detectedRegion && (
              <span class="note-warn">Nie znalazłem tego miejsca. Podróż zapisze się bez pinezki, dystans liczę do stolicy.</span>
            )}
            {c && regionList.length > 0 && (
              <div class="region-chips" role="group" aria-label={`${regionWord(c.iso).many} w aplikacji`}>
                {regionList.map((r) => (
                  <button key={r.key} type="button" aria-pressed={detected === r.id} onClick={() => setRegion(r.name)}>
                    {r.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div class="two-cols">
            <div class="field">
              <label for="f-from">3 · PRZYLOT</label>
              <input id="f-from" class="input mono" type="date" value={from} onInput={(e) => changeFrom((e.target as HTMLInputElement).value)} />
            </div>
            <div class="field">
              <label for="f-to">POWRÓT</label>
              <input
                id="f-to"
                class="input mono"
                type="date"
                value={to}
                min={from}
                onInput={(e) => {
                  toFollows.current = false;
                  setTo((e.target as HTMLInputElement).value);
                }}
              />
            </div>
          </div>

          <div class="stamp-preview">
            <span class="mono-label">Podgląd pieczątki</span>
            <Stamp trip={{ id: existing?.id ?? 'preview', iso: c?.iso ?? '??', region, from: from || todayKey(), to: to || null }} />
          </div>

          {error && (
            <span class="form-error" role="alert">
              {error}
            </span>
          )}
          {isNewCountry && (
            <span class="note-muted" style={{ textAlign: 'center' }}>
              Po zapisaniu {c.name} zaświeci się na mapie jako odwiedzony kraj.
            </span>
          )}
          <button class="btn primary big" type="submit" disabled={saving}>
            <Icon name="stamp" size={22} />
            {existing ? 'Zapisz zmiany' : 'Przybij pieczątkę'}
          </button>
          {existing && (
            <a class="btn outline" href={hrefs.flight(existing.id)}>
              <Icon name="plane" size={20} />
              Leć jeszcze raz
            </a>
          )}
          {existing && (
            <button class="btn danger" type="button" onClick={() => void remove()}>
              Usuń podróż
            </button>
          )}
          {!existing && isNewCountry && (
            <button class="link-btn" type="button" style={{ alignSelf: 'center' }} onClick={() => void markOnly()}>
              Nie pamiętam dat, oznacz tylko jako odwiedzony
            </button>
          )}
        </form>
      </div>
      <TabBar active={null} />
    </div>
  );
}
