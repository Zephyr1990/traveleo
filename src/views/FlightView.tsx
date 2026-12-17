import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { stampLook } from '../components/Stamp';
import { country, COUNTRY_COUNT } from '../lib/countries';
import { fullDate } from '../lib/dates';
import { cameraAt, flightKmTo, flightTarget, kmAt, PHASES, phaseAt, planFlight, STAMP_AT, visitNumber, type FlightPlan } from '../lib/flight';
import { COUNTRY_FORMS, plural, thousands } from '../lib/format';
import { countrySpread, drawGlobe, loadGlobe, type GlobeData } from '../lib/globe';
import { hrefs, navigate } from '../lib/router';
import { trips, visited } from '../lib/store';
import type { Country, Trip } from '../lib/types';

const STATUS = { start: 'START', rise: 'WZNOSZENIE', flight: 'W LOCIE', landing: 'LĄDOWANIE', stamp: 'NA MIEJSCU' } as const;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Route `#/flight/<id>`: the globe flies from Warsaw to the trip and stamps it. */
export function FlightView({ id, fresh }: { id: string; fresh: boolean }) {
  const trip = trips.value.find((t) => t.id === id);
  const c = trip ? country(trip.iso) : undefined;
  if (!trip || !c) {
    return (
      <div class="flight-screen">
        <div class="empty" style={{ color: 'var(--paper)' }}>
          Nie ma takiej podróży.
          <a class="btn primary" href={hrefs.passport()}>
            Paszport
          </a>
        </div>
      </div>
    );
  }
  return <Flight key={trip.id} trip={trip} c={c} fresh={fresh} />;
}

function Codes({ text, gold = false }: { text: string; gold?: boolean }) {
  return (
    <span class={`flight-codes${gold ? ' gold' : ''}`} aria-hidden="true">
      {text.split('').map((ch, i) => (
        <span key={i}>{ch}</span>
      ))}
    </span>
  );
}

function Flight({ trip, c, fresh }: { trip: Trip; c: Country; fresh: boolean }) {
  const target = useMemo(() => flightTarget(trip, c), [trip, c]);
  const km = flightKmTo(target);
  const visit = visitNumber(trip, trips.value);
  const reduce = useMemo(prefersReducedMotion, []);
  const [time, setTime] = useState(reduce ? STAMP_AT : 0);
  const skipped = useRef(reduce);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  /** Leaving replaces the flight in history, so Back does not fly again. */
  const leave = (hash: string) => (e: MouseEvent) => {
    e.preventDefault();
    navigate(hash, { replace: true });
  };

  function skip() {
    skipped.current = true;
    setTime(STAMP_AT);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      skip();
      return;
    }
    let live = true;
    let raf = 0;
    let data: GlobeData | null = null;
    let plan: FlightPlan | null = null;
    let spread = 0.05;
    let size = { w: 0, h: 0 };
    let now = 0;

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { w, h };
      plan = planFlight(target, spread, w, h);
    };
    const draw = (t: number) => {
      if (!data || !plan || !size.w) return;
      drawGlobe(ctx, data, { width: size.w, height: size.h, camera: cameraAt(plan, t), plan, target, iso: c.iso, sharp: t >= STAMP_AT });
    };

    loadGlobe()
      .then((d) => {
        if (!live) return;
        data = d;
        spread = countrySpread(d.full.shapes, c.iso);
        resize();
        const start = performance.now();
        const tick = (at: number) => {
          if (!live) return;
          now = skipped.current ? STAMP_AT : Math.min(STAMP_AT, at - start);
          draw(now);
          setTime(now);
          if (now < STAMP_AT) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => live && skip());

    const onResize = () => {
      if (!data) return;
      resize();
      if (now >= STAMP_AT) draw(now);
    };
    window.addEventListener('resize', onResize);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const phase = phaseAt(time);
  const landed = phase.id === 'stamp';

  const look = stampLook(trip.id);
  const place = target.label.toLocaleUpperCase('pl');
  const inPassport = visited.value.size;

  return (
    <div class={`flight-screen${landed ? ' landed' : ''}`} onClick={landed ? undefined : skip}>
      <canvas ref={canvasRef} class="flight-globe" role="img" aria-label={`Globus: lot z Warszawy do miejsca ${target.label}, ${c.name}`} />

      <div class="flight-top">
        {landed ? (
          <span class="flight-landed" role="status">
            WYLĄDOWANO · {place}
          </span>
        ) : (
          <>
            <span class="flight-kicker">{fresh ? 'NOWY WYJAZD ZAPISANY' : 'LOT JESZCZE RAZ'}</span>
            <button
              class="flight-skip"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                skip();
              }}
            >
              Pomiń
            </button>
          </>
        )}
      </div>

      {!landed && (
        <>
          <div class="flight-route">
            <div class="flight-board" role="img" aria-label={`Warszawa, WAW, do ${c.name}, ${c.iso3}`}>
              <Codes text="WAW" />
              <span class="flight-arrow" aria-hidden="true">
                →
              </span>
              <Codes text={c.iso3} gold />
            </div>
            <span class="flight-sub">
              WARSZAWA → {place} · {fullDate(trip.from)}
            </span>
          </div>

          <div class="flight-bottom">
            <div class="flight-meter">
              <span class="flight-km">
                {thousands(kmAt(km, time))} <small>/ {thousands(km)} km</small>
              </span>
              <span class="flight-status">{STATUS[phase.id]}</span>
            </div>
            <div class="flight-phases" aria-hidden="true">
              {PHASES.map((p, i) => {
                const fill = i < phase.index ? 1 : i === phase.index ? phase.progress : 0;
                return (
                  <div key={p.id} class={i === phase.index ? 'on' : undefined}>
                    <span style={{ background: `linear-gradient(90deg, var(--visited) ${fill * 100}%, var(--tab-line) ${fill * 100}%)` }} />
                    <small>{p.label}</small>
                  </div>
                );
              })}
            </div>
            <span class="flight-hint">Dotknij ekranu, aby przejść od razu do pieczątki</span>
          </div>
        </>
      )}

      {landed && (
        <div class="flight-land">
          <div class="flight-stamp" style={{ color: look.color }}>
            <span class="k">{visit > 1 ? '✈ POWRÓT · RETURN' : '✈ WJAZD · ENTRY'}</span>
            <span class={`c${c.name.length > 14 ? ' long' : ''}`}>{c.name}</span>
            {trip.region && <span class="r">{trip.region}</span>}
            <i />
            <span class="d">{fullDate(trip.from)}</span>
            <span class="n">{visit > 1 ? `POWRÓT · WIZYTA NR ${visit}` : `TRAVELEO · WIZYTA NR ${visit}`}</span>
          </div>

          <div class="flight-card">
            <div class="flight-facts">
              <div>
                <span>Z WARSZAWY</span>
                <b>{thousands(km)} km</b>
              </div>
              <div>
                <span>W PASZPORCIE</span>
                <b>
                  {inPassport}{' '}
                  <small>
                    / {COUNTRY_COUNT} {plural(COUNTRY_COUNT, COUNTRY_FORMS)}
                  </small>
                </b>
              </div>
            </div>
            <div class="flight-actions">
              <a class="btn outline" href={hrefs.country(c.iso)} onClick={leave(hrefs.country(c.iso))}>
                Karta kraju
              </a>
              <a class="btn wish" href={hrefs.passport()} onClick={leave(hrefs.passport())}>
                Gotowe
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
