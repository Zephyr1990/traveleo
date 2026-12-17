import { useMemo, useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { BADGE_GROUPS, evaluateBadges, latestBadge, nextBadge, type BadgeState } from '../lib/badges';
import { fullDate } from '../lib/dates';
import { thousands } from '../lib/format';
import { hrefs } from '../lib/router';
import { tripRegions } from '../lib/tripRegions';
import { markedOnly, trips } from '../lib/store';
import { SectionTabs } from './CollectionsView';

function amount(n: number, need: number): string {
  return need >= 10000 ? `${Math.round(n / 1000)}k` : thousands(n);
}

function Patch({ b, ink, size = 68 }: { b: BadgeState; ink: string; size?: number }) {
  const style = b.done
    ? { background: ink, color: '#F3EEE3', boxShadow: `inset 0 0 0 4px ${ink}, inset 0 0 0 5.5px #F3EEE3, 0 2px 0 rgba(14,34,51,.25)` }
    : undefined;
  const cls = `patch${b.done ? '' : ' locked'}${b.def.glyph.length > 4 ? ' small-text' : ''}`;
  return (
    <span class={cls} style={{ ...style, width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      {b.def.glyph}
    </span>
  );
}

export function BadgesView() {
  const list = trips.value;
  const marked = markedOnly.value;
  const regionMap = tripRegions.value;
  const states = useMemo(() => evaluateBadges({ trips: list, markedOnly: marked, tripRegions: regionMap }), [list, marked, regionMap]);
  const [open, setOpen] = useState<string | null>(null);
  const earned = states.filter((s) => s.done).length;
  const latest = latestBadge(states);
  const next = nextBadge(states);
  const inkOf = (s: BadgeState) => BADGE_GROUPS.find((g) => g.id === s.def.group)!.ink;

  return (
    <div class="screen paper-2">
      <header class="navy-head double">
        <a class="pill" href={hrefs.stats()}>
          <Icon name="back" size={20} stroke={2} />
          Statystyki
        </a>
        <SectionTabs active="badges" />
        <div class="head-row">
          <div class="head-title">
            <span class="kicker">Osiągnięcia</span>
            <h1 class="display">Plakietki</h1>
          </div>
          <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: '30px', color: 'var(--wish)' }}>
            {earned}
            <span style={{ fontSize: '18px', color: 'var(--pale)' }}> / {states.length}</span>
          </span>
        </div>
        <div class="badge-progress" aria-hidden="true">
          <span style={{ width: `${Math.round((earned / states.length) * 100)}%` }} />
        </div>
      </header>

      {(latest || next) && (
        <div class="badge-latest">
          {latest ? <Patch b={latest} ink={inkOf(latest)} size={56} /> : next && <Patch b={next} ink={inkOf(next)} size={56} />}
          <div>
            {latest ? (
              <>
                <span class="kicker" style={{ fontSize: '10px' }}>
                  Ostatnio zdobyta · {fullDate(latest.earnedAt!).slice(3)}
                </span>
                <span style={{ fontWeight: 600, fontSize: '15px' }}>
                  {latest.def.name}: {latest.def.description.toLowerCase()}
                </span>
              </>
            ) : (
              <span class="kicker" style={{ fontSize: '10px' }}>
                Pierwsza plakietka czeka
              </span>
            )}
            {next && (
              <span style={{ fontSize: '12px', color: 'var(--pale)' }}>
                Następna: {next.def.name} ({amount(next.have, next.def.need)}/{amount(next.def.need, next.def.need)})
              </span>
            )}
          </div>
        </div>
      )}

      {BADGE_GROUPS.map((g) => {
        const items = states.filter((s) => s.def.group === g.id);
        const got = items.filter((s) => s.done).length;
        const selected = items.find((s) => s.def.id === open);
        return (
          <section key={g.id} class="badge-group">
            <div class="year-line">
              <span style={{ font: '600 11px var(--mono)', letterSpacing: '2px', textTransform: 'uppercase' }}>{g.title}</span>
              <i />
              <span>
                {got}/{items.length}
              </span>
            </div>
            <div class="badge-grid">
              {items.map((s) => (
                <button
                  key={s.def.id}
                  type="button"
                  class="badge"
                  aria-expanded={open === s.def.id}
                  aria-label={`${s.def.name}: ${s.done ? 'zdobyta' : 'jeszcze nie'}`}
                  onClick={() => setOpen(open === s.def.id ? null : s.def.id)}
                >
                  <Patch b={s} ink={g.ink} />
                  <span class="bn">{s.def.name}</span>
                  {!s.done && (
                    <span class="bar">
                      <span style={{ width: `${Math.min(100, Math.round((s.have / s.def.need) * 100))}%`, background: g.ink }} />
                    </span>
                  )}
                  <span class="bs">{s.done ? 'zdobyta' : `${amount(s.have, s.def.need)}/${amount(s.def.need, s.def.need)}`}</span>
                </button>
              ))}
              {selected && (
                <div class="badge-detail">
                  <b>{selected.def.name}.</b> {selected.def.description}.
                  {selected.done && selected.earnedAt ? ` Zdobyta ${fullDate(selected.earnedAt)}.` : ''}
                </div>
              )}
            </div>
          </section>
        );
      })}
      <TabBar active="stats" />
    </div>
  );
}
