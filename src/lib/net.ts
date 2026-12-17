import { getCache, putCache } from './db';

export async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Returns the cached value when it is younger than maxAgeMs, else loads it; on failure falls back to any cached value. */
export async function cached<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<T | null> {
  const hit = await getCache(key).catch(() => undefined);
  if (hit && Date.now() - Date.parse(hit.fetchedAt) < maxAgeMs) return hit.value as T;
  try {
    const value = await load();
    await putCache(key, value).catch(() => undefined);
    return value;
  } catch {
    return hit ? (hit.value as T) : null;
  }
}
