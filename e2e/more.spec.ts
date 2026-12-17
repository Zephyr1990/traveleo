import { expect, test } from '@playwright/test';
import { mockNetwork, seed } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test('the destination finder narrows results', async ({ page }) => {
  await page.goto('./#/discover');
  await page.getByRole('button', { name: 'Kiedykolwiek' }).click();
  const count = page.locator('.results-head b');
  const before = Number((await count.textContent())!.split(' ')[0]);
  await page.getByRole('button', { name: 'do 4 h' }).click();
  await page.getByRole('button', { name: 'Działa EKUZ' }).click();
  const after = Number((await count.textContent())!.split(' ')[0]);
  expect(after).toBeLessThan(before);
  await expect(page.locator('.result').first()).toContainText('EKUZ ✓');
});

test('collections, a custom collection and badges', async ({ page }) => {
  await seed(page, { trips: [{ id: 't1', iso: 'HR', region: 'Dalmacja', from: '2025-07-05' }] });
  await page.goto('./#/collections');
  await expect(page.getByRole('link', { name: /Unia Europejska/ })).toContainText('1/ 27');
  await page.getByRole('link', { name: 'Własna kolekcja' }).click();
  await page.getByLabel('NAZWA').fill('Bałkany');
  await page.getByRole('button', { name: /Chorwacja/ }).click();
  await page.getByRole('button', { name: /Czarnogóra/ }).click();
  await page.getByRole('button', { name: 'Zapisz kolekcję' }).click();
  await expect(page.getByRole('heading', { name: 'Bałkany' })).toBeVisible();
  await expect(page.getByLabel('odwiedzony')).toHaveCount(1);
  await page.goto('./#/badges');
  await expect(page.getByRole('button', { name: 'Pierwszy stempel: zdobyta' })).toBeVisible();
  await expect(page.locator('.badge')).toHaveCount(27);
});

test('time replay steps through the years', async ({ page }) => {
  await seed(page, {
    trips: [
      { id: 't1', iso: 'PT', region: 'Lizbona', from: '2023-09-09', lat: 38.72, lon: -9.14 },
      { id: 't2', iso: 'ES', region: 'Teneryfa', from: '2025-03-12', lat: 28.29, lon: -16.63 },
    ],
  });
  await page.goto('./#/replay');
  await expect(page.locator('.replay-card .y')).toHaveText('2025');
  await page.getByRole('button', { name: '2023' }).click();
  await expect(page.locator('.replay-card')).toContainText('Portugalia (Lizbona)');
  await page.getByRole('button', { name: '2024' }).click();
  await expect(page.locator('.replay-card')).toContainText('Rok bez podróży');
});

test('a backup can be restored', async ({ page }) => {
  await page.goto('./#/settings');
  const backup = {
    app: 'traveleo',
    version: 1,
    exportedAt: '2026-12-17T10:00:00Z',
    statuses: [{ iso: 'JP', status: 'wish', score: null, updatedAt: '2026-01-01' }],
    trips: [{ id: 'x', iso: 'GR', region: 'Kreta', from: '2023-06-20', to: null, lat: null, lon: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' }],
    collections: [],
  };
  page.once('dialog', (d) => void d.accept());
  await page.locator('input[type=file]').setInputFiles({ name: 'traveleo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText('Kopia wczytana.')).toBeVisible();
  await page.goto('./#/passport');
  await expect(page.getByRole('link', { name: /WJAZD.*Grecja.*Kreta/ })).toBeVisible();
});

test('a backup reminder appears on the map and one tap saves the file', async ({ page }) => {
  await mockNetwork(page);
  await page.addInitScript(() => localStorage.setItem('traveleo.mapHintSeen', '1'));
  await seed(page, { trips: [{ id: 't1', iso: 'PT', region: 'Lizbona', from: '2023-09-09', to: '2023-09-15' }] });
  await page.goto('./#/');
  const banner = page.getByRole('button', { name: /Czas na kopię danych/ });
  await expect(banner).toBeVisible();
  const download = page.waitForEvent('download');
  await banner.click();
  expect((await download).suggestedFilename()).toMatch(/^traveleo-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(banner).toBeHidden();
  await page.goto('./#/passport');
  await expect(page.getByLabel('Kopia zapasowa')).toContainText('ostatnia dziś');
});
