import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { capitalClimate, CLIMATE_YEARS } from '../lib/climate';
import { country, flagUrl } from '../lib/countries';
import { MONTH_LETTERS } from '../lib/dates';
import { buildFacts, monthLook, type Fact } from '../lib/facts';
import { rateFor, rateTable, type RateTable } from '../lib/rates';
import { hrefs } from '../lib/router';

function Tile({ f, wide = false }: { f: Fact; wide?: boolean }) {
  return (
    <div class={wide ? 'tile wide' : 'tile'}>
      <span class={`level ${f.level}`} aria-hidden="true" />
      <span class="l">
        {f.n} · {f.label}
      </span>
      <span class="v">{f.value}</span>
      {f.note && <span class="n">{f.note}</span>}
      {f.link && (
        <a href={f.link.href} target="_blank" rel="noopener noreferrer">
          {f.link.text}
        </a>
      )}
    </div>
  );
}

function Row({ f }: { f: Fact }) {
  return (
    <div class="fact-row">
      <span class={`level ${f.level}`} aria-hidden="true" />
      <div>
        <span class="l">
          {f.n} · {f.label}
        </span>
        <span class="v">{f.value}</span>
        {f.note && <span class="n">{f.note}</span>}
        {f.link && (
          <a href={f.link.href} target="_blank" rel="noopener noreferrer">
            {f.link.text}
          </a>
        )}
      </div>
    </div>
  );
}

const LEVEL_TEXT = { ok: 'jak w Polsce', info: 'warto wiedzieć', todo: 'trzeba załatwić' };

export function DetailsView({ iso }: { iso: string }) {
  const c = country(iso);
  const [rates, setRates] = useState<RateTable | null>(null);
  const [climate, setClimate] = useState<number[] | null>(null);

  useEffect(() => {
    if (!c) return;
    let live = true;
    rateTable()
      .then((t) => live && setRates(t))
      .catch(() => undefined);
    capitalClimate(c.iso, c.capLat, c.capLon)
      .then((t) => live && setClimate(t))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [iso]);

  if (!c) {
    return (
      <div class="screen paper">
        <div class="empty">Nie znam takiego kraju.</div>
        <TabBar active="map" />
      </div>
    );
  }

  const facts = buildFacts(c, { rate: rateFor(rates, c.currencies[0]?.code ?? '') });
  const f = (n: number) => facts.find((x) => x.n === n)!;
  const temps = climate ?? c.temps;
  const look = monthLook(c, temps);

  return (
    <div class="screen paper">
      <header class="navy-head details-head">
        <a class="pill" href={hrefs.country(c.iso)}>
          <Icon name="back" size={20} stroke={2} />
          {c.name}
        </a>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <img class="flag-thumb" src={flagUrl(c.iso)} alt="" style={{ objectFit: 'contain' }} />
          <div class="head-title">
            <span class="kicker">{c.name}</span>
            <h1 class="display" style={{ fontSize: '38px' }}>
              Przed wyjazdem
            </h1>
            <span class="head-sub">16 informacji dla podróżnych z Polski</span>
          </div>
        </div>
        <div class="legend-chips">
          {(['ok', 'info', 'todo'] as const).map((l) => (
            <span key={l}>
              <i class={`level ${l}`} />
              {LEVEL_TEXT[l]}
            </span>
          ))}
        </div>
      </header>

      <section class="section">
        <h2 class="section-title">
          <i>A</i>Na miejscu
        </h2>
        <div class="tiles">
          <Tile f={f(1)} />
          <Tile f={f(2)} />
          <Tile f={f(3)} wide />
          <Tile f={f(4)} />
          <Tile f={f(5)} />
          <Tile f={f(6)} />
          <Tile f={f(7)} />
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">
          <i>B</i>Formalności
        </h2>
        <div class="fact-list">
          <Row f={f(8)} />
          <Row f={f(9)} />
          <Row f={f(10)} />
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">
          <i>C</i>Kiedy jechać
        </h2>
        <div class="tile" style={{ gap: '10px' }}>
          <span class="l">11-12 · Najlepsze miesiące i średnia temp. ({c.capitalPl})</span>
          <div class="months">
            {temps.map((t, i) => (
              <div key={i}>
                <span class={`m ${look[i]}`} aria-label={`Miesiąc ${i + 1}: ${look[i] === 'best' ? 'najlepiej' : look[i] === 'ok' ? 'dobrze' : 'słabiej'}`}>
                  {MONTH_LETTERS[i]}
                </span>
                <span class="t">{t}°</span>
              </div>
            ))}
          </div>
          <div class="month-legend">
            <span>
              <i style={{ background: 'var(--ok)' }} />
              najlepiej
            </span>
            <span>
              <i style={{ background: 'var(--wish)' }} />
              dobrze
            </span>
            <span>
              <i style={{ background: 'var(--line)' }} />
              słabiej
            </span>
          </div>
          <span class="n">
            {climate
              ? `Temperatury: średnie miesięczne z lat ${CLIMATE_YEARS} (Open-Meteo).`
              : 'Temperatury orientacyjne. Dokładne średnie pobiorą się, gdy będziesz online.'}
          </span>
        </div>
        <div class="tiles">
          <Tile f={f(13)} />
          <Tile f={f(14)} />
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">
          <i>D</i>Bezpieczeństwo i zdrowie
        </h2>
        <div class="fact-list">
          <Row f={f(15)} />
          <Row f={f(16)} />
        </div>
      </section>

      <div class="end-card">
        <span class="mono-label">Koniec karty</span>
        <span>
          Kursy walut pobierane na bieżąco. Wizy, szczepienia, ocena i koszty to opis przygotowany w aplikacji (stan wiedzy 2026),
          sprawdź je przed wyjazdem w podanych źródłach.
        </span>
      </div>
      <TabBar active="map" />
    </div>
  );
}
