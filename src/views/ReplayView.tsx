import { geoPath } from 'd3-geo';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useWorld } from '../components/CountryOutline';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { country, WARSAW } from '../lib/countries';
import { COUNTRY_FORMS, plural, thousands } from '../lib/format';
import { replayYears } from '../lib/replay';
import { arcPath, replayProjection } from '../lib/replayMap';
import { hrefs } from '../lib/router';
import { markedOnly, trips } from '../lib/store';
import { recordReplay, videoFile, videoSupported } from '../lib/video';

const MW = 358;
const MH = 330;

type VideoState = { state: 'idle' } | { state: 'recording'; progress: number } | { state: 'ready'; file: File; url: string } | { state: 'error'; message: string };

export function ReplayView() {
  const world = useWorld();
  const years = useMemo(() => replayYears(trips.value, markedOnly.value), [trips.value, markedOnly.value]);
  const [idx, setIdx] = useState(Math.max(0, years.length - 1));
  const [playing, setPlaying] = useState(false);
  const [video, setVideo] = useState<VideoState>({ state: 'idle' });

  const projection = useMemo(() => replayProjection(years, MW, MH), [years]);
  const shapes = useMemo(() => {
    if (!world) return null;
    const path = geoPath(projection);
    return world.map((s) => ({ iso: s.properties.iso, d: path(s) ?? '' })).filter((s) => s.d);
  }, [world, projection]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setIdx((i) => {
        if (i >= years.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 1600);
    return () => clearInterval(timer);
  }, [playing, years.length]);

  useEffect(() => () => {
    if (video.state === 'ready') URL.revokeObjectURL(video.url);
  }, [video]);

  if (!years.length) {
    return (
      <div class="screen night">
        <header class="board-head" style={{ flexDirection: 'column', gap: '10px' }}>
          <a class="pill" href={hrefs.stats()}>
            <Icon name="back" size={20} stroke={2} />
            Statystyki
          </a>
          <h1 class="display" style={{ fontSize: '38px' }}>
            Podróż w czasie
          </h1>
        </header>
        <div class="empty" style={{ color: 'var(--pale)' }}>
          Dodaj podróże z datami, a zobaczysz, jak Twoja mapa zapełniała się rok po roku.
          <a class="btn primary" href={hrefs.newTrip()}>
            Dodaj podróż
          </a>
        </div>
        <TabBar active="stats" />
      </div>
    );
  }

  const y = years[Math.min(idx, years.length - 1)];
  const home = projection([WARSAW.lon, WARSAW.lat]) as [number, number];
  const xy = (p: { lat: number; lon: number }) => projection([p.lon, p.lat]) as [number, number];
  const oldArcs = years
    .slice(0, idx)
    .flatMap((prev) => prev.trips.map((t) => arcPath(home, xy(t.point))))
    .join('');
  const newArcs = y.trips.map((t) => arcPath(home, xy(t.point))).join('');
  const places = y.trips.map((t) => `${country(t.trip.iso)?.name ?? t.trip.iso}${t.trip.region ? ` (${t.trip.region})` : ''}`);
  const cls = (iso: string | null) => (!iso ? '#22394D' : y.added.has(iso) ? '#F2C14E' : y.before.has(iso) ? '#E8743F' : '#2F4D66');

  async function makeVideo() {
    if (!world) return;
    setPlaying(false);
    setVideo({ state: 'recording', progress: 0 });
    try {
      const blob = await recordReplay(world, years, (progress) => setVideo({ state: 'recording', progress }));
      const file = videoFile(blob);
      setVideo({ state: 'ready', file, url: URL.createObjectURL(file) });
    } catch {
      setVideo({ state: 'error', message: 'Nie udało się nagrać wideo w tej przeglądarce.' });
    }
  }

  async function share() {
    if (video.state !== 'ready') return;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [video.file] })) {
      try {
        await nav.share({ files: [video.file], title: 'Traveleo: podróż w czasie' });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = video.url;
    a.download = video.file.name;
    a.click();
  }

  return (
    <div class="screen night">
      <header class="board-head" style={{ flexDirection: 'column', gap: '10px' }}>
        <a class="pill" href={hrefs.stats()}>
          <Icon name="back" size={20} stroke={2} />
          Statystyki
        </a>
        <div class="head-title">
          <span class="kicker">Odtwarzanie podróży</span>
          <h1 class="display" style={{ fontSize: '38px' }}>
            Podróż w czasie
          </h1>
        </div>
      </header>

      <div class="replay-map">
        <svg viewBox={`0 0 ${MW} ${MH}`} role="img" aria-label={`Mapa odwiedzonych krajów do roku ${y.year}`}>
          {shapes?.map((s, i) => (
            <path key={i} d={s.d} fill={cls(s.iso)} stroke="#0E2233" stroke-width="0.5" />
          ))}
          <path d={oldArcs} fill="none" stroke="#F3EEE3" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="3 4" stroke-linecap="round" />
          <path d={newArcs} fill="none" stroke="#F2C14E" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round" />
          {years.slice(0, idx + 1).flatMap((prev) =>
            prev.trips.map((t) => {
              const [x, py] = xy(t.point);
              return <circle key={t.trip.id} cx={x} cy={py} r="5" fill={prev === y ? '#F2C14E' : '#F3EEE3'} stroke="#0E2233" stroke-width="2" />;
            }),
          )}
          <circle cx={home[0]} cy={home[1]} r="6" fill="#F3EEE3" stroke="#0E2233" stroke-width="3" />
          <text x={home[0] + 10} y={home[1] + 4} style={{ font: '600 10px var(--mono)' }} fill="#F3EEE3" stroke="#0E2233" stroke-width="3" paint-order="stroke">
            DOM
          </text>
        </svg>
        <div class="replay-legend">
          <span>
            <i class="dot" style={{ background: 'var(--wish)', width: '8px', height: '8px' }} />w tym roku
          </span>
          <span>
            <i class="dot" style={{ background: 'var(--visited)', width: '8px', height: '8px' }} />
            wcześniej
          </span>
        </div>
      </div>

      <div class="replay-controls">
        <div class="replay-play">
          <button
            type="button"
            aria-label={playing ? 'Zatrzymaj' : 'Odtwórz od początku'}
            onClick={() => {
              if (playing) return setPlaying(false);
              if (idx >= years.length - 1) setIdx(0);
              setPlaying(true);
            }}
          >
            <Icon name={playing ? 'pause' : 'play'} size={26} />
          </button>
          <div class="replay-track">
            <div class="badge-progress">
              <span style={{ width: `${years.length > 1 ? (idx / (years.length - 1)) * 100 : 100}%` }} />
            </div>
            <div class="replay-years">
              {years.map((r, i) => (
                <button
                  key={r.year}
                  type="button"
                  aria-pressed={i === idx}
                  onClick={() => {
                    setPlaying(false);
                    setIdx(i);
                  }}
                >
                  {r.year}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div class="replay-card">
          <span class="y">{y.year}</span>
          <span class="t">
            <b>{places.length ? places.join(' · ') : 'Rok bez podróży'}</b>
            <span>
              +{y.added.size} {plural(y.added.size, COUNTRY_FORMS)} · {y.total} łącznie · {thousands(y.km)} km
            </span>
          </span>
        </div>

        {video.state === 'idle' && (
          <button class="btn ghost-light big" type="button" disabled={!world || !videoSupported()} onClick={() => void makeVideo()}>
            <Icon name="video" size={22} />
            {videoSupported() ? 'Zapisz jako wideo' : 'Wideo niedostępne w tej przeglądarce'}
          </button>
        )}
        {video.state === 'recording' && (
          <div class="btn ghost-light big" role="status">
            Nagrywam… {Math.round(video.progress * 100)}%
          </div>
        )}
        {video.state === 'ready' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <video src={video.url} controls playsInline muted style={{ width: '100%', borderRadius: '12px' }} />
            <button class="btn primary big" type="button" onClick={() => void share()}>
              <Icon name="download" size={22} />
              Udostępnij albo zapisz wideo
            </button>
            <button class="link-btn" type="button" style={{ color: 'var(--pale)', alignSelf: 'center' }} onClick={() => setVideo({ state: 'idle' })}>
              Nagraj od nowa
            </button>
          </div>
        )}
        {video.state === 'error' && (
          <span class="note-warn" role="alert" style={{ color: 'var(--wish)' }}>
            {video.message}
          </span>
        )}
      </div>
      <TabBar active="stats" />
    </div>
  );
}
