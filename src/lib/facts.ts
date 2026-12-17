import { EU } from './countries';
import { decimal, hours, thousands } from './format';
import { ekuz, flightKm, flightTime, plugsLikePoland, plugsPartly, roamLikeAtHome } from './travel';
import type { Country } from './types';

/** ok: like in Poland, info: good to know, todo: needs doing before the trip. */
export type Level = 'ok' | 'info' | 'todo';

export interface Fact {
  n: number;
  label: string;
  value: string;
  note: string;
  level: Level;
  link?: { href: string; text: string };
}

export interface Rate {
  /** PLN for one unit of the currency. */
  pln: number;
  date: string;
  source: string;
}

export const GOV_TRAVEL = 'https://www.gov.pl/web/dyplomacja/informacje-dla-podrozujacych';
export const GOV_GIS = 'https://www.gov.pl/web/gis';

function displayName(type: 'language' | 'currency', code: string): string {
  try {
    const name = new Intl.DisplayNames(['pl'], { type }).of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : code;
  } catch {
    return code;
  }
}

export function languageNames(c: Country): string[] {
  return c.languages
    .map((code) => displayName('language', code))
    .filter((name) => !/^[a-z]{3}$/.test(name))
    .map((name) => name.charAt(0).toUpperCase() + name.slice(1));
}

export function currencyName(code: string): string {
  return displayName('currency', code);
}

/** "1 EUR = 4,21 zł" for strong currencies, "1 zł ≈ 370 KRW" for weak ones. */
export function formatRate(code: string, pln: number): string {
  if (pln >= 0.5) return `1 ${code} = ${decimal(pln, 2)} zł`;
  const per = 1 / pln;
  return `1 zł ≈ ${per >= 100 ? thousands(per) : decimal(per, per >= 10 ? 0 : 1)} ${code}`;
}

/** Minutes east of UTC for a time zone at a given moment. */
export function offsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

function diffText(min: number): string {
  if (min === 0) return 'Bez różnicy';
  const h = Math.abs(min) / 60;
  const text = Number.isInteger(h) ? String(h) : decimal(h);
  return `${min > 0 ? '+' : '−'}${text} h`;
}

/** Time difference to Poland in winter and summer. */
export function timeDifference(tz: string, year: number): { winter: number; summer: number } {
  const jan = new Date(Date.UTC(year, 0, 15, 12));
  const jul = new Date(Date.UTC(year, 6, 15, 12));
  return {
    winter: offsetMinutes(tz, jan) - offsetMinutes('Europe/Warsaw', jan),
    summer: offsetMinutes(tz, jul) - offsetMinutes('Europe/Warsaw', jul),
  };
}

const TIPS = [
  { value: 'Nie daje się', note: 'Nie ma takiego zwyczaju' },
  { value: 'Zaokrąglenie', note: 'Zaokrąglij rachunek w górę' },
  { value: 'Około 10%', note: 'W restauracjach przy dobrej obsłudze' },
  { value: '15-20%', note: 'Napiwek praktycznie obowiązkowy' },
];

const ENGLISH = ['', 'słabo', 'średnio', 'dobrze'];

const ETA_NAMES: Record<string, string> = {
  US: 'ESTA',
  CA: 'eTA',
  GB: 'ETA',
  KR: 'K-ETA',
  IL: 'ETA-IL',
  NZ: 'NZeTA',
  AU: 'eVisitor',
};

function entryFact(c: Country): Pick<Fact, 'value' | 'note' | 'level'> {
  const e = c.entry;
  switch (e.kind) {
    case 'ID':
      return { value: 'Dowód osobisty', note: 'Swobodny przepływ osób w UE', level: 'ok' };
    case 'ID90':
      return { value: 'Dowód osobisty, do 90 dni', note: 'Paszport niepotrzebny', level: 'ok' };
    case 'P':
      return { value: `Paszport, bez wizy do ${e.days} dni`, note: 'Paszport ważny min. 6 miesięcy od wjazdu', level: 'info' };
    case 'ETA':
      return {
        value: `Paszport i zezwolenie ${ETA_NAMES[c.iso] ?? 'elektroniczne'}`,
        note: `Bez wizy do ${e.days} dni, zezwolenie złóż online przed wylotem`,
        level: 'todo',
      };
    case 'EV':
      return { value: `E-wiza, do ${e.days} dni`, note: 'Złóż wniosek online przed wyjazdem', level: 'todo' };
    case 'VOA':
      return { value: `Wiza na lotnisku, do ${e.days} dni`, note: 'Często da się ją też załatwić online wcześniej', level: 'todo' };
    case 'V':
      return { value: 'Wiza wymagana', note: 'Złóż wniosek w ambasadzie przed wyjazdem', level: 'todo' };
  }
}

function cardNote(score: number): string {
  if (score >= 8) return 'Kartą zapłacisz prawie wszędzie';
  if (score >= 6) return 'Karta w miastach, gotówka na prowincji';
  return 'Miej gotówkę, kartą głównie w hotelach i sieciówkach';
}

function vaxFact(c: Country): Pick<Fact, 'value' | 'note' | 'level'> {
  const v = new Set(c.vax);
  const parts: string[] = [];
  if (v.has('Y')) parts.push('świadectwo szczepienia na żółtą febrę');
  if (v.has('y')) parts.push('zalecana żółta febra');
  if (v.has('A')) parts.push('zalecane WZW A i dur brzuszny');
  if (v.has('M')) parts.push('ryzyko malarii, zapytaj o profilaktykę');
  if (!parts.length) return { value: 'Brak obowiązkowych', note: 'Wystarczą standardowe szczepienia', level: 'ok' };
  const text = parts.join('; ');
  return {
    value: v.has('Y') ? 'Żółta febra obowiązkowa' : 'Zalecane szczepienia',
    note: `${text.charAt(0).toUpperCase()}${text.slice(1)}. Idź do medycyny podróży 6-8 tygodni przed wyjazdem.`,
    level: v.has('Y') || v.has('M') ? 'todo' : 'info',
  };
}

export interface FactInput {
  rate: Rate | null;
  now?: Date;
}

export function buildFacts(c: Country, input: FactInput): Fact[] {
  const now = input.now ?? new Date();
  const cur = c.currencies[0];
  const plugsText = `Typ ${c.plugs.join(' / ')}, ${c.voltage} V`;
  const plugs: Fact = plugsLikePoland(c)
    ? { n: 1, label: 'Gniazdko', value: plugsText, note: 'Polska wtyczka pasuje', level: 'ok' }
    : plugsPartly(c)
      ? { n: 1, label: 'Gniazdko', value: plugsText, note: 'Nie wszędzie pasuje polska wtyczka, weź przejściówkę', level: 'info' }
      : {
          n: 1,
          label: 'Gniazdko',
          value: plugsText,
          note: `Potrzebna przejściówka${c.voltage < 200 ? '; niższe napięcie, sprawdź zasilacze' : ''}`,
          level: 'todo',
        };
  const drive: Fact =
    c.drive === 'R'
      ? { n: 2, label: 'Ruch', value: 'Prawostronny', note: 'Kierownica po lewej, jak u nas', level: 'ok' }
      : { n: 2, label: 'Ruch', value: 'Lewostronny', note: 'Uważaj przy przechodzeniu i wynajmie auta', level: 'info' };
  const currency: Fact = cur
    ? {
        n: 3,
        label: 'Waluta i płatności',
        value: `${currencyName(cur.code).replace(/^./, (ch) => ch.toUpperCase())} (${cur.code}${cur.symbol ? `, ${cur.symbol}` : ''})`,
        note: `${input.rate ? `${formatRate(cur.code, input.rate.pln)} · ${input.rate.source}, ${input.rate.date}. ` : ''}${cardNote(c.score)}`,
        level: cur.code === 'EUR' || cur.code === 'PLN' ? 'ok' : 'info',
      }
    : { n: 3, label: 'Waluta i płatności', value: 'Brak danych', note: cardNote(c.score), level: 'info' };
  const tip = TIPS[c.tip];
  const langs = languageNames(c).slice(0, 2);
  const water: Fact =
    c.water === 1
      ? { n: 6, label: 'Woda z kranu', value: 'Pitna', note: 'Można pić prosto z kranu', level: 'ok' }
      : c.water === 2
        ? { n: 6, label: 'Woda z kranu', value: 'Pitna', note: 'Lokalni i tak częściej piją filtrowaną lub butelkowaną', level: 'info' }
        : { n: 6, label: 'Woda z kranu', value: 'Niepitna', note: 'Pij butelkowaną, uważaj na lód w napojach', level: 'todo' };
  const em = c.emergency;
  const emergency: Fact = EU.has(c.iso)
    ? { n: 7, label: 'Numer alarmowy', value: '112', note: 'Jeden numer do wszystkich służb, jak w Polsce', level: 'ok' }
    : em
      ? (() => {
          const nums = [...new Set([em.police, em.ambulance, em.fire].filter(Boolean))];
          const note =
            nums.length === 1 ? 'Jeden numer do wszystkich służb' : `Policja ${em.police} · pogotowie ${em.ambulance} · straż ${em.fire}`;
          return { n: 7, label: 'Numer alarmowy', value: nums.join(' · '), note, level: 'info' as const };
        })()
      : { n: 7, label: 'Numer alarmowy', value: 'Brak danych', note: 'Zapytaj w hotelu albo zapisz numer ambasady', level: 'todo' };
  const entry: Fact = {
    n: 8,
    label: 'Dokument wjazdu',
    ...entryFact(c),
    link: { href: GOV_TRAVEL, text: 'Sprawdź aktualne zasady na gov.pl' },
  };
  const roaming: Fact = roamLikeAtHome(c)
    ? { n: 9, label: 'Roaming', value: 'Jak w domu (UE)', note: 'Rozmowy i internet w cenie krajowego abonamentu', level: 'ok' }
    : c.iso === 'CH' || c.iso === 'GB'
      ? { n: 9, label: 'Roaming', value: 'Poza UE', note: 'Sprawdź pakiet u operatora, część ofert obejmuje ten kraj', level: 'info' }
      : { n: 9, label: 'Roaming', value: 'Poza UE, drogi roaming', note: 'Kup eSIM przed wylotem albo kartę na lotnisku', level: 'todo' };
  const insurance: Fact = ekuz(c)
    ? {
        n: 10,
        label: 'Ubezpieczenie',
        value: 'EKUZ działa',
        note:
          c.iso === 'GB'
            ? 'W publicznej służbie zdrowia (NHS); prywatne ubezpieczenie i tak warto mieć'
            : 'Publiczna opieka jak dla miejscowych; prywatne ubezpieczenie i tak warto mieć',
        level: c.iso === 'GB' ? 'info' : 'ok',
      }
    : { n: 10, label: 'Ubezpieczenie', value: 'EKUZ nie działa', note: 'Wykup prywatne ubezpieczenie podróżne', level: 'todo' };
  const diff = timeDifference(c.tz, now.getFullYear());
  const time: Fact = {
    n: 13,
    label: 'Różnica czasu',
    value: diff.winter === diff.summer ? diffText(diff.winter) : `${diffText(diff.winter)} zimą`,
    note: diff.winter === diff.summer ? 'Przez cały rok' : `${diffText(diff.summer)} latem`,
    level: Math.abs(diff.winter) >= 240 ? 'info' : 'ok',
  };
  const km = flightKm(c);
  const flight: Fact =
    c.iso === 'PL'
      ? { n: 14, label: 'Lot z Polski', value: 'Jesteś w domu', note: '', level: 'ok' }
      : {
          n: 14,
          label: 'Lot z Polski',
          value: `${hours(flightTime(c))} · WAW → ${c.capitalPl}`,
          note: `${thousands(km)} km w linii prostej${km < 700 ? '; blisko, rozważ też auto lub pociąg' : ''}. Czas lotu szacunkowy.`,
          level: km > 5000 ? 'info' : 'ok',
          link: {
            href: `https://www.google.com/travel/flights?hl=pl&q=${encodeURIComponent(`Flights from Warsaw to ${c.capital}`)}`,
            text: 'Sprawdź połączenia i przesiadki',
          },
        };
  const msz: Fact = {
    n: 15,
    label: 'Ostrzeżenia MSZ',
    value: 'Sprawdź przed wyjazdem',
    note: 'Poziom ostrzeżenia zmienia się, aplikacja go nie zgaduje',
    level: 'todo',
    link: { href: GOV_TRAVEL, text: 'Komunikaty MSZ na gov.pl' },
  };
  return [
    plugs,
    drive,
    currency,
    { n: 4, label: 'Napiwki', value: tip.value, note: tip.note, level: c.tip >= 2 ? 'info' : 'ok' },
    {
      n: 5,
      label: 'Język',
      value: langs.join(', ') || 'Brak danych',
      note: `Angielski: ${ENGLISH[c.english]}`,
      level: c.english === 3 ? 'ok' : 'info',
    },
    water,
    emergency,
    entry,
    roaming,
    insurance,
    time,
    flight,
    msz,
    { n: 16, label: 'Szczepienia', ...vaxFact(c), link: { href: GOV_GIS, text: 'Zalecenia GIS dla podróżnych' } },
  ];
}

/** Months worth going (best), fine (warm enough, not best) and the rest. */
export function monthLook(c: { best: readonly number[] }, temps: readonly number[]): ('best' | 'ok' | 'meh')[] {
  return temps.map((t, i) => (c.best.includes(i + 1) ? 'best' : t >= 12 && t <= 30 ? 'ok' : 'meh'));
}
