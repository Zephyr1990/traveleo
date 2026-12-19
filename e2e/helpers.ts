import type { Page } from '@playwright/test';

/** Answers every outside service the app calls, so tests run offline and stay stable. */
export async function mockNetwork(page: Page, opts: { place?: { lat: string; lon: string; display_name: string } | null } = {}): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/api\.nbp\.pl\/api\/exchangerates\/tables\/A/, (r) =>
    r.fulfill({
      json: [
        {
          effectiveDate: '2026-12-16',
          rates: [
            { code: 'EUR', mid: 4.21 },
            { code: 'USD', mid: 3.65 },
            { code: 'KRW', mid: 0.0027 },
          ],
        },
      ],
    }),
  );
  await page.route(/api\.nbp\.pl\/api\/exchangerates\/tables\/B/, (r) => r.fulfill({ json: [] }));
  await page.route(/open\.er-api\.com/, (r) => r.abort());
  await page.route(/archive-api\.open-meteo\.com/, (r) => r.abort());
  const place = opts.place === undefined ? { lat: '28.29', lon: '-16.63', display_name: 'Teneryfa, Wyspy Kanaryjskie, Hiszpania' } : opts.place;
  await page.route(/nominatim\.openstreetmap\.org/, (r) => r.fulfill({ json: place ? [place] : [] }));
  await page.route(/geocoding-api\.open-meteo\.com/, (r) => r.fulfill({ json: {} }));
}

export interface Seed {
  statuses?: { iso: string; status: 'visited' | 'wish' | null; score: number | null }[];
  trips?: { id: string; iso: string; region: string; from: string; to?: string | null; lat?: number | null; lon?: number | null }[];
  /** Attraction keys ticked as seen. */
  seen?: string[];
}

/** Writes data straight into the app's database before it loads. */
export async function seed(page: Page, data: Seed): Promise<void> {
  await page.goto('./');
  await page.evaluate(async (d) => {
    await new Promise<void>((resolve, reject) => {
      // No version: use whatever the app created; a fresh database starts at version 1 and the app upgrades it.
      const req = indexedDB.open('traveleo');
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('statuses')) db.createObjectStore('statuses', { keyPath: 'iso' });
        if (!db.objectStoreNames.contains('trips')) db.createObjectStore('trips', { keyPath: 'id' }).createIndex('by-iso', 'iso');
        if (!db.objectStoreNames.contains('collections')) db.createObjectStore('collections', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        if (d.seen?.length && !db.objectStoreNames.contains('seen')) {
          db.close();
          reject(new Error('seed: the app has not created the "seen" store yet'));
          return;
        }
        const tx = db.transaction(d.seen?.length ? ['statuses', 'trips', 'seen'] : ['statuses', 'trips'], 'readwrite');
        for (const key of d.seen ?? []) tx.objectStore('seen').put({ key, at: '2026-01-01T00:00:00Z' });
        for (const s of d.statuses ?? []) tx.objectStore('statuses').put({ ...s, updatedAt: '2026-01-01T00:00:00Z' });
        for (const t of d.trips ?? [])
          tx.objectStore('trips').put({ to: null, lat: null, lon: null, ...t, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, data);
  // The app read its data before the seed was written.
  await page.reload();
}

const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];

async function tapDay(page: Page, key: string): Promise<void> {
  const [y, m, d] = key.split('-').map(Number);
  await page.getByLabel('Rok', { exact: true }).selectOption(String(y));
  await page.getByLabel('Miesiąc', { exact: true }).selectOption(String(m - 1));
  await page.getByRole('button', { name: `${d} ${MONTHS_GEN[m - 1]} ${y}`, exact: true }).click();
}

/** Picks a trip's dates in the range calendar: arrival, then return if given. */
export async function pickDates(page: Page, from: string, to?: string): Promise<void> {
  const summary = page.getByRole('button', { name: /^Termin:/ });
  if ((await summary.getAttribute('aria-expanded')) !== 'true') await summary.click();
  await tapDay(page, from);
  if (to) await tapDay(page, to);
}
