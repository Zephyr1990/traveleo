import { z } from 'zod';
import { fullDate } from './dates';
import type { Rate } from './facts';
import { cached, fetchJson } from './net';

const NbpTable = z.array(
  z.object({
    effectiveDate: z.string(),
    rates: z.array(z.object({ code: z.string(), mid: z.number() })),
  }),
);

const OpenEr = z.object({
  result: z.literal('success'),
  time_last_update_unix: z.number(),
  rates: z.record(z.string(), z.number()),
});

export interface RateTable {
  /** PLN for one unit of each currency. */
  pln: Record<string, number>;
  date: string;
  source: string;
}

/** NBP tables A (main currencies, daily) and B (the rest, weekly). */
export async function loadNbp(): Promise<RateTable> {
  const [a, b] = await Promise.all([
    fetchJson('https://api.nbp.pl/api/exchangerates/tables/A/?format=json'),
    fetchJson('https://api.nbp.pl/api/exchangerates/tables/B/?format=json').catch(() => []),
  ]);
  const ta = NbpTable.parse(a)[0];
  const tb = NbpTable.safeParse(b).data?.[0];
  const pln: Record<string, number> = {};
  for (const r of tb?.rates ?? []) pln[r.code] = r.mid;
  for (const r of ta.rates) pln[r.code] = r.mid;
  return { pln, date: ta.effectiveDate, source: 'NBP' };
}

/** Fallback when NBP is unreachable: rates per 1 PLN, inverted. */
export async function loadOpenEr(): Promise<RateTable> {
  const data = OpenEr.parse(await fetchJson('https://open.er-api.com/v6/latest/PLN'));
  const pln: Record<string, number> = {};
  for (const [code, perPln] of Object.entries(data.rates)) if (perPln > 0) pln[code] = 1 / perPln;
  return { pln, date: new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10), source: 'open.er-api.com' };
}

const SIX_HOURS = 6 * 60 * 60 * 1000;

export async function rateTable(): Promise<RateTable | null> {
  return cached('rates', SIX_HOURS, () => loadNbp().catch(() => loadOpenEr()));
}

export function rateFor(table: RateTable | null, code: string): Rate | null {
  if (!table) return null;
  if (code === 'PLN') return { pln: 1, date: fullDate(table.date), source: table.source };
  const pln = table.pln[code];
  return pln ? { pln, date: fullDate(table.date), source: table.source } : null;
}
