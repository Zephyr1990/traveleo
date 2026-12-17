import { z } from 'zod';
import { cached, fetchJson } from './net';

const Archive = z.object({
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_mean: z.array(z.number().nullable()),
  }),
});

/** Average temperature per month (January first) from daily means. */
export function monthlyMeans(time: readonly string[], temps: readonly (number | null)[]): number[] | null {
  const sum = Array<number>(12).fill(0);
  const n = Array<number>(12).fill(0);
  time.forEach((day, i) => {
    const t = temps[i];
    if (t == null) return;
    const m = Number(day.slice(5, 7)) - 1;
    sum[m] += t;
    n[m]++;
  });
  if (n.some((x) => x === 0)) return null;
  return sum.map((s, i) => Math.round(s / n[i]));
}

export const CLIMATE_YEARS = '2015-2024';

/** Monthly averages for the capital from Open-Meteo's historical weather (2015-2024). Cached for good. */
export async function capitalClimate(iso: string, lat: number, lon: number): Promise<number[] | null> {
  return cached(`climate:${iso}`, Number.POSITIVE_INFINITY, async () => {
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}` +
      '&start_date=2015-01-01&end_date=2024-12-31&daily=temperature_2m_mean&timezone=GMT';
    const data = Archive.parse(await fetchJson(url, 15000));
    const means = monthlyMeans(data.daily.time, data.daily.temperature_2m_mean);
    if (!means) throw new Error('incomplete climate data');
    return means;
  });
}
