import { expect, test } from '@playwright/test';
import { mockNetwork, pickDates, seed } from './helpers';

test('adding a trip stamps the passport and marks the country on the map', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('./#/trip/new');
  await page.getByLabel('1 · KRAJ').fill('hiszp');
  await page.getByRole('option', { name: 'Hiszpania' }).click();
  await page.getByLabel('2 · REGION (WPISZ DOWOLNIE)').fill('Teneryfa');
  await expect(page.getByText('Znaleziono na mapie')).toBeVisible();
  await pickDates(page, '2025-03-12', '2025-03-19');
  await expect(page.getByRole('button', { name: /^Termin:/ })).toContainText('12.03.2025 → 19.03.2025');
  await expect(page.getByRole('button', { name: /^Termin:/ })).toContainText('8 dni');
  await expect(page.locator('.stamp-preview')).toContainText('12.03 → 19.03');
  await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();

  // With reduced motion the flight skips straight to the stamp.
  await expect(page).toHaveURL(/#\/flight\/[^/]+\/new$/);
  await expect(page.getByRole('status')).toHaveText('WYLĄDOWANO · TENERYFA');
  await expect(page.locator('.flight-stamp')).toContainText('TRAVELEO · WIZYTA NR 1');
  await page.getByRole('link', { name: 'Gotowe' }).click();

  await expect(page).toHaveURL(/#\/passport$/);
  await expect(page.getByRole('link', { name: /WJAZD.*Hiszpania.*Teneryfa/ })).toBeVisible();
  await expect(page.getByText('1 podróż · 1 kraj · od 2025')).toBeVisible();

  await page.getByRole('link', { name: 'Mapa', exact: true }).click();
  await expect(page.locator('path[data-iso="ES"]').first()).toHaveClass(/visited/);
  await expect(page.locator('.pin-label')).toHaveText('TENERYFA');

  await page.getByRole('link', { name: 'Statystyki', exact: true }).click();
  await expect(page.getByRole('img', { name: '001' })).toBeVisible();
  await expect(page.getByText('Hiszpania, Teneryfa · 03.2025')).toBeVisible();
});

test('a region that cannot be found still saves, without a pin', async ({ page }) => {
  await mockNetwork(page, { place: null });
  await page.goto('./#/trip/new/IT');
  await page.getByLabel('2 · REGION (WPISZ DOWOLNIE)').fill('Gdzieś daleko');
  await expect(page.getByText('Nie znalazłem tego miejsca')).toBeVisible();
  await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();
  await page.getByRole('link', { name: 'Gotowe' }).click();
  await expect(page.getByRole('link', { name: /WJAZD.*Włochy.*Gdzieś daleko/ })).toBeVisible();
});

test('a trip can be edited and deleted', async ({ page }) => {
  await mockNetwork(page);
  await seed(page, { trips: [{ id: 't1', iso: 'PT', region: 'Lizbona', from: '2023-09-09', to: '2023-09-15' }] });
  await page.goto('./#/passport');
  await page.getByRole('link', { name: /WJAZD.*Portugalia/ }).click();
  await expect(page.getByRole('link', { name: 'Leć jeszcze raz' })).toHaveAttribute('href', '#/flight/t1');
  // An edit opens with the calendar folded, showing the saved dates.
  await expect(page.getByRole('button', { name: 'Termin: 09.09.2023 → 15.09.2023' })).toHaveAttribute('aria-expanded', 'false');
  await pickDates(page, '2023-09-09', '2023-09-16');
  // Saving an edit goes back to the passport, without a flight.
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(page).toHaveURL(/#\/passport$/);
  await page.getByRole('link', { name: /WJAZD.*Portugalia/ }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Usuń podróż' }).click();
  await expect(page.getByText('Paszport jest jeszcze pusty')).toBeVisible();
});

test('a country can be marked visited without dates', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('./#/country/DE');
  await page.getByRole('link', { name: 'Byłem tu' }).click();
  await page.getByRole('button', { name: 'Nie pamiętam dat, oznacz tylko jako odwiedzony' }).click();
  await expect(page).toHaveURL(/#\/country\/DE$/);
  await expect(page.getByText('ODWIEDZONY', { exact: true })).toBeVisible();
  await page.goto('./#/passport');
  await expect(page.getByRole('link', { name: 'Niemcy' })).toBeVisible();
});

test('an island is still found when OpenStreetMap refuses the search', async ({ page }) => {
  await mockNetwork(page);
  await page.route(/nominatim\.openstreetmap\.org/, (r) => r.fulfill({ status: 429, body: '' }));
  await page.route(/geocoding-api\.open-meteo\.com/, (r) =>
    r.fulfill({ json: { results: [{ name: 'Teneryfa', latitude: 28.33, longitude: -16.51 }] } }),
  );
  await page.goto('./#/trip/new/ES');
  await page.getByLabel('2 · REGION (WPISZ DOWOLNIE)').fill('Teneryfa');
  await expect(page.getByText('Znaleziono na mapie')).toBeVisible();
});

test('one calendar picks the whole trip, a week long until the return is tapped', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('./#/trip/new/IT');
  const summary = page.getByRole('button', { name: /^Termin:/ });
  await pickDates(page, '2019-08-03');
  await expect(summary).toContainText('03.08.2019 → 10.08.2019');
  await expect(page.getByText('Teraz stuknij dzień powrotu')).toBeVisible();
  // A day before the arrival starts the trip again from that day.
  await page.getByRole('button', { name: '1 sierpnia 2019', exact: true }).click();
  await expect(summary).toContainText('01.08.2019 → 08.08.2019');
  await page.getByRole('button', { name: '14 sierpnia 2019', exact: true }).click();
  await expect(summary).toContainText('01.08.2019 → 14.08.2019');
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.stamp-preview')).toContainText('01.08 → 14.08');
});
