export function isDateKey(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Moves a date key by whole days: addDays("2025-03-12", 7) is "2025-03-19". */
export function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2025-03-12" to "12.03". */
export function dayMonth(key: string): string {
  return `${key.slice(8, 10)}.${key.slice(5, 7)}`;
}

/** "2025-03-12" to "12.03.2025". */
export function fullDate(key: string): string {
  return `${key.slice(8, 10)}.${key.slice(5, 7)}.${key.slice(0, 4)}`;
}

export function yearOf(key: string): number {
  return Number(key.slice(0, 4));
}

export function monthOf(key: string): number {
  return Number(key.slice(5, 7));
}

export const MONTHS_SHORT = ['Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze', 'Lip', 'Sie', 'Wrz', 'Paź', 'Lis', 'Gru'];
export const MONTH_LETTERS = ['S', 'L', 'M', 'K', 'M', 'C', 'L', 'S', 'W', 'P', 'L', 'G'];
export const MONTHS_LOCATIVE = ['w styczniu', 'w lutym', 'w marcu', 'w kwietniu', 'w maju', 'w czerwcu', 'w lipcu', 'w sierpniu', 'we wrześniu', 'w październiku', 'w listopadzie', 'w grudniu'];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Best months as "IV-VI, IX-X", "XI-IV" across the new year, or "cały rok". */
export function monthsText(months: readonly number[]): string {
  const set = new Set(months);
  if (set.size === 0) return '-';
  if (set.size === 12) return 'cały rok';
  // Start a run at a month whose previous month is not in the set, so runs can wrap around December.
  const starts = [...set].filter((m) => !set.has(m === 1 ? 12 : m - 1)).sort((a, b) => a - b);
  const runs = starts.map((start) => {
    let end = start;
    while (set.has(end === 12 ? 1 : end + 1)) end = end === 12 ? 1 : end + 1;
    return start === end ? ROMAN[start - 1] : `${ROMAN[start - 1]}-${ROMAN[end - 1]}`;
  });
  return runs.join(', ');
}
