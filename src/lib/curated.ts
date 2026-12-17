import type { Curated, Entry } from './types';

export class CuratedError extends Error {}

const MONTHS = /^(\d{1,2})(?:-(\d{1,2}))?$/;

/** "4-6,9-10" or "11-3" (wraps around the new year) to month numbers. */
export function parseMonths(text: string): number[] {
  const months = new Set<number>();
  for (const part of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = MONTHS.exec(part);
    if (!m) throw new CuratedError(`bad months "${part}"`);
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || from > 12 || to < 1 || to > 12) throw new CuratedError(`bad months "${part}"`);
    for (let i = from; ; i = (i % 12) + 1) {
      months.add(i);
      if (i === to) break;
    }
  }
  return [...months].sort((a, b) => a - b);
}

export function parseEntry(text: string): Entry {
  if (text === 'ID') return { kind: 'ID' };
  if (text === 'ID90') return { kind: 'ID90' };
  if (text === 'V') return { kind: 'V' };
  const m = /^(P|ETA|EV|VOA)(\d+)$/.exec(text);
  if (!m) throw new CuratedError(`bad entry "${text}"`);
  return { kind: m[1] as 'P' | 'ETA' | 'EV' | 'VOA', days: Number(m[2]) };
}

function int(text: string, what: string, min: number, max: number): number {
  const n = Number(text.replace('+', ''));
  if (!Number.isInteger(n) || n < min || n > max) throw new CuratedError(`bad ${what} "${text}"`);
  return n;
}

/** Parses one curated file: lines of 16 "|"-separated fields; "#" lines are comments. */
export function parseCurated(text: string): Map<string, Curated> {
  const out = new Map<string, Curated>();
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const f = line.split('|').map((s) => s.trim());
    try {
      if (f.length !== 16) throw new CuratedError(`expected 16 fields, got ${f.length}`);
      const [iso, capitalPl, score, cost, drive, plugs, voltage, tip, english, water, entry, best, temps, vax, dishes, why] = f;
      if (!/^[A-Z]{2}$/.test(iso)) throw new CuratedError(`bad iso "${iso}"`);
      if (out.has(iso)) throw new CuratedError(`duplicate ${iso}`);
      if (drive !== 'L' && drive !== 'R') throw new CuratedError(`bad drive "${drive}"`);
      if (!/^[A-O]+$/.test(plugs)) throw new CuratedError(`bad plugs "${plugs}"`);
      if (!/^[AYyM]*$/.test(vax)) throw new CuratedError(`bad vax "${vax}"`);
      const t = temps.split(',').map((s) => int(s.trim(), 'temp', -40, 45));
      if (t.length !== 12) throw new CuratedError('expected 12 temps');
      const d = dishes.split(';').map((s) => s.trim()).filter(Boolean);
      if (d.length < 2) throw new CuratedError('expected 2+ dishes');
      if (!capitalPl || !why) throw new CuratedError('empty capital or reason');
      out.set(iso, {
        capitalPl,
        score: int(score, 'score', 1, 10),
        cost: int(cost, 'cost', -90, 300),
        drive,
        plugs: plugs.split(''),
        voltage: int(voltage, 'voltage', 100, 240),
        tip: int(tip, 'tip', 0, 3) as Curated['tip'],
        english: int(english, 'english', 1, 3) as Curated['english'],
        water: int(water, 'water', 0, 2) as Curated['water'],
        entry: parseEntry(entry),
        best: parseMonths(best),
        temps: t,
        vax: vax.split(''),
        dishes: d,
        why,
      });
    } catch (e) {
      throw new CuratedError(`line ${i + 1}: ${(e as Error).message}`);
    }
  }
  return out;
}
