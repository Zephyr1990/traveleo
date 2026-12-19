import { useState } from 'preact/hooks';
import { addDays, fullDate, todayKey } from '../lib/dates';
import { Icon } from './Icon';

const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const FIRST_YEAR = 1950;

/** Default trip length: after the arrival tap the return sits a week later until it is tapped. */
export const TRIP_DAYS = 7;

function key(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Days between two date keys, both counted: 12-19 March is 8 days. */
export function tripDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
}

function daysWord(n: number): string {
  return n === 1 ? 'dzień' : 'dni';
}

/** The month grid: Monday first, blank cells before the 1st. */
function monthCells(y: number, m: number): (string | null)[] {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const lead = (first + 6) % 7;
  const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(key(y, m, d));
  return cells;
}

interface Props {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  /** Start with the calendar shown (new trips). */
  initiallyOpen?: boolean;
  label: string;
}

/**
 * One calendar for the whole trip: the first tap is the arrival, the second the return.
 * Month and year pickers jump years back for old trips.
 */
export function DateRangePicker({ from, to, onChange, initiallyOpen = false, label }: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const [view, setView] = useState(() => {
    const k = from || todayKey();
    return { y: Number(k.slice(0, 4)), m: Number(k.slice(5, 7)) - 1 };
  });
  // 'start': the next tap sets the arrival; 'end': it sets the return.
  const [phase, setPhase] = useState<'start' | 'end'>('start');
  const thisYear = new Date().getFullYear();
  const today = todayKey();

  function move(delta: number) {
    setView(({ y, m }) => {
      const n = y * 12 + m + delta;
      return { y: Math.floor(n / 12), m: ((n % 12) + 12) % 12 };
    });
  }

  function pick(day: string) {
    if (phase === 'start' || day < from) {
      onChange(day, addDays(day, TRIP_DAYS));
      setPhase('end');
    } else {
      onChange(from, day);
      setPhase('start');
      setOpen(false);
    }
  }

  const days = from && to ? tripDays(from, to) : 0;
  const summary = from ? (to && to !== from ? `${fullDate(from)} → ${fullDate(to)}` : fullDate(from)) : 'Wybierz daty';
  const years: number[] = [];
  for (let y = thisYear + 2; y >= FIRST_YEAR; y--) years.push(y);

  return (
    <div class="range-picker">
      <button type="button" class="input range-summary" aria-expanded={open} aria-label={`${label}: ${summary}`} onClick={() => setOpen(!open)}>
        <span class="mono">{summary}</span>
        {days > 0 && <span class="range-days">{days} {daysWord(days)}</span>}
        <Icon name={open ? 'minus' : 'plus'} size={16} stroke={2.2} />
      </button>
      {open && (
        <div class="calendar" role="group" aria-label="Kalendarz">
          <div class="cal-head">
            <button type="button" class="cal-nav" aria-label="Poprzedni miesiąc" onClick={() => move(-1)}>
              <Icon name="back" size={18} stroke={2.2} />
            </button>
            <select aria-label="Miesiąc" value={view.m} onChange={(e) => setView({ ...view, m: Number((e.target as HTMLSelectElement).value) })}>
              {MONTHS.map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </select>
            <select aria-label="Rok" value={view.y} onChange={(e) => setView({ ...view, y: Number((e.target as HTMLSelectElement).value) })}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button type="button" class="cal-nav" aria-label="Następny miesiąc" onClick={() => move(1)}>
              <Icon name="next" size={18} stroke={2.2} />
            </button>
          </div>
          <div class="cal-grid">
            {WEEKDAYS.map((d) => (
              <span key={d} class="cal-wd">
                {d}
              </span>
            ))}
            {monthCells(view.y, view.m).map((day, i) => {
              if (!day) return <span key={`b${i}`} />;
              const isStart = day === from;
              const isEnd = !!to && day === to;
              const inside = !!from && !!to && day > from && day < to;
              const cls = ['cal-day', isStart && 'start', isEnd && 'end', inside && 'inside', phase === 'end' && (inside || isEnd) && 'tentative', day === today && 'today']
                .filter(Boolean)
                .join(' ');
              const d = Number(day.slice(8, 10));
              return (
                <button
                  key={day}
                  type="button"
                  class={cls}
                  aria-label={`${d} ${MONTHS_GEN[view.m]} ${view.y}`}
                  aria-pressed={isStart || isEnd}
                  onClick={() => pick(day)}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <span class="note-muted cal-hint" aria-live="polite">
            {phase === 'start' ? 'Stuknij dzień przylotu.' : `Teraz stuknij dzień powrotu (na razie ${TRIP_DAYS} dni później).`}
          </span>
        </div>
      )}
    </div>
  );
}
