import { expect, test } from '@playwright/test';
import { mockNetwork, seed } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test('a country card lists top attractions with a "seen" tick and its regions', async ({ page }) => {
  await page.goto('./#/country/ES');
  await expect(page.getByRole('heading', { name: 'Warto zobaczyć' })).toBeVisible();
  await expect(page.getByText('0 z 5 widziane')).toBeVisible();
  const alhambra = page.getByRole('button', { name: 'Widziałem: Alhambra' });
  await alhambra.click();
  await expect(alhambra).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('1 z 5 widziane')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wikipedia ↗' }).first()).toHaveAttribute('href', /wikipedia\.org\/w\/index\.php\?title=(Specjalna%3ASzukaj|Special%3ASearch)&search=/);
  await expect(page.getByRole('link', { name: 'Google Maps ↗' }).first()).toHaveAttribute('href', /google\.com\/maps\/search/);

  // Seven regions: numbered markers on the outline and tiles below.
  await expect(page.locator('.region-marker')).toHaveCount(7);
  await expect(page.locator('.region-tile')).toHaveCount(7);
  await expect(page.getByText('0 z 7 odwiedzone')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Widziałem: Alhambra' })).toHaveAttribute('aria-pressed', 'true');
});

test('a trip added from a region card marks the region as visited', async ({ page }) => {
  await page.goto('./#/country/ES');
  await page.getByRole('link', { name: 'Region 1: Wyspy Kanaryjskie' }).click();
  await expect(page.getByRole('heading', { name: 'Wyspy Kanaryjskie' })).toBeVisible();
  await expect(page.getByText('ES · REGION 1/7')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Widziałem: Park Narodowy Teide' })).toBeVisible();
  await expect(page.getByText('Jeszcze tu nie byłeś.', { exact: false })).toBeVisible();

  await page.getByRole('link', { name: 'Dodaj podróż w ten region' }).click();
  await expect(page.getByLabel('2 · REGION (WPISZ DOWOLNIE)')).toHaveValue('Wyspy Kanaryjskie');
  await expect(page.getByRole('button', { name: 'Wyspy Kanaryjskie' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('2 · REGION (WPISZ DOWOLNIE)').fill('Teneryfa');
  await expect(page.getByRole('button', { name: 'Wyspy Kanaryjskie' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();
  await expect(page).toHaveURL(/#\/flight\/[^/]+\/new$/);

  await page.goto('./#/country/ES/region/kanary');
  await expect(page.getByText('✓ BYŁEŚ TU')).toBeVisible();
  await page.goto('./#/country/ES');
  await expect(page.getByText('1 z 7 odwiedzone')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Region 1: Wyspy Kanaryjskie, odwiedzony' })).toBeVisible();
});

test('a region gets its own score', async ({ page }) => {
  await page.goto('./#/country/IT/region/rzym');
  await expect(page.getByLabel('Ocena 7 na 10')).toBeVisible();
  await page.getByRole('button', { name: 'Zmień moją ocenę' }).click();
  await page.getByRole('group', { name: 'Twoja ocena regionu' }).getByRole('button', { name: '5', exact: true }).click();
  await expect(page.getByLabel('Ocena 5 na 10')).toBeVisible();
  await page.goto('./#/country/IT');
  await expect(page.getByRole('link', { name: /Rzym i Lacjum.*5\/10/ })).toBeVisible();
});

test('a two-week area of the USA has a day-by-day route', async ({ page }) => {
  await page.goto('./#/country/US');
  await expect(page.getByRole('heading', { name: 'obszary na 2 tygodnie' })).toBeVisible();
  await page.locator('.region-tile', { hasText: 'Parki Południowego Zachodu' }).click();
  await expect(page.getByText('US · OBSZAR 2/10')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trasa na 14 dni' })).toBeVisible();
  const route = page.locator('.route');
  await expect(route).toContainText('Las Vegas');
  await expect(route).toContainText('Moab');
  await expect(route).toContainText('Dzień 14: Las Vegas, powrót i wylot');
  await expect(page.getByText('14 dni · 13 nocy')).toBeVisible();
});

test('South-East Asia has two-week areas with routes too', async ({ page }) => {
  await page.goto('./#/country/TH');
  await expect(page.getByRole('heading', { name: 'obszary na 2 tygodnie' })).toBeVisible();
  await expect(page.locator('.region-tile')).toHaveCount(3);
  await page.locator('.region-tile', { hasText: 'Morze Andamańskie' }).click();
  await expect(page.getByText('TH · OBSZAR 2/3')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trasa na 14 dni' })).toBeVisible();
  await expect(page.locator('.route')).toContainText('Dzień 14: Krabi, prom na ląd i wylot');
  await expect(page.getByRole('link', { name: 'Wikipedia ↗' }).first()).toHaveAttribute('href', /pl\.wikipedia\.org/);
});

test('trips are matched to regions from what was typed', async ({ page }) => {
  await seed(page, {
    trips: [
      { id: 'a', iso: 'HR', region: 'Split', from: '2021-07-01' },
      { id: 'b', iso: 'HR', region: 'Rovinj', from: '2022-07-01' },
      { id: 'c', iso: 'HR', region: 'Dubrownik', from: '2023-07-01' },
      { id: 'd', iso: 'HR', region: 'Zadar', from: '2024-07-01' },
      { id: 'e', iso: 'HR', region: 'Zagrzeb', from: '2025-07-01' },
    ],
  });
  await page.goto('./#/country/HR');
  await expect(page.getByText('5 z 5 odwiedzone')).toBeVisible();
  await page.goto('./#/badges');
  await expect(page.getByRole('button', { name: 'Kraj na wylot: zdobyta' })).toBeVisible();
  await page.goto('./#/stats');
  await expect(page.locator('.board-tile', { hasText: 'REGIONY' }).locator('b')).toHaveText('5');
  await expect(page.locator('.board-tile', { hasText: 'NA WYLOT' }).locator('b')).toHaveText('1');
});

test('a region name that the map search does not know still gets a pin in that region', async ({ page }) => {
  await mockNetwork(page, { place: null });
  await page.goto('./#/trip/new/PT/azory');
  await expect(page.getByLabel('2 · REGION (WPISZ DOWOLNIE)')).toHaveValue('Azory');
  await expect(page.getByText('pinezka trafi na środek regionu: Azory')).toBeVisible();
  await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();
  await expect(page).toHaveURL(/#\/flight\/[^/]+\/new$/);
  const trip = await page.evaluate(
    () =>
      new Promise<{ lat: number | null; lon: number | null }>((resolve) => {
        const req = indexedDB.open('traveleo');
        req.onsuccess = () => {
          const get = req.result.transaction('trips').objectStore('trips').getAll();
          get.onsuccess = () => resolve(get.result[0]);
        };
      }),
  );
  expect(trip.lat).toBeGreaterThan(36);
  expect(trip.lat).toBeLessThan(40);
  expect(trip.lon).toBeLessThan(-24);
});

test('the map can mark regions instead of whole countries', async ({ page }) => {
  await seed(page, {
    trips: [{ id: 't1', iso: 'ES', region: 'Teneryfa', from: '2024-02-01', lat: 28.29, lon: -16.63 }],
    statuses: [{ iso: 'DE', status: 'visited', score: null }],
  });
  await page.goto('./#/map');
  await expect(page.locator('path.land[data-iso="ES"]').first()).toHaveClass(/visited/);
  await expect(page.locator('path.region')).toHaveCount(0);

  await page.getByRole('button', { name: 'Regiony' }).click();
  await expect(page.getByRole('button', { name: 'Regiony' })).toHaveAttribute('aria-pressed', 'true');
  // Spain is drawn region by region: only the Canaries are lit, the rest of the country is muted.
  await expect(page.locator('path.region[data-iso="ES"]')).toHaveCount(7);
  await expect(page.locator('path.region.visited')).toHaveCount(1);
  await expect(page.locator('path.region.visited')).toHaveAttribute('data-region', 'kanary');
  await expect(page.locator('path.land[data-iso="ES"]').first()).toHaveClass(/partial/);
  await expect(page.locator('.ticket-bar')).toContainText('Odwiedzone regiony');

  // The choice is remembered.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Regiony' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('path.region.visited')).toHaveCount(1);
});
