import { expect, test } from '@playwright/test';
import { mockNetwork, seed } from './helpers';

test('a return visit gets a "powrót" stamp with the visit number', async ({ page }) => {
  await mockNetwork(page);
  await seed(page, { trips: [{ id: 't1', iso: 'ES', region: 'Sewilla', from: '2023-10-02' }] });
  await page.goto('./#/trip/new/ES');
  await page.getByLabel('2 · REGION (WPISZ DOWOLNIE)').fill('Teneryfa');
  await expect(page.getByText('Znaleziono na mapie')).toBeVisible();
  await page.getByLabel('3 · PRZYLOT').fill('2025-03-12');
  await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();
  const stamp = page.locator('.flight-stamp');
  await expect(stamp).toContainText('POWRÓT · RETURN');
  await expect(stamp).toContainText('POWRÓT · WIZYTA NR 2');
  await expect(stamp).toContainText('12.03.2025');
  await expect(page.locator('.flight-card')).toContainText('1 / 197 krajów');
  await page.getByRole('link', { name: 'Karta kraju' }).click();
  await expect(page).toHaveURL(/#\/country\/ES$/);
});

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('a new trip flies from Warsaw, and a tap skips to the stamp', async ({ page }) => {
    await mockNetwork(page);
    await page.goto('./#/trip/new/KR');
    await page.getByLabel('3 · PRZYLOT').fill('2026-04-14');
    await page.getByRole('button', { name: 'Przybij pieczątkę' }).click();

    await expect(page.getByText('NOWY WYJAZD ZAPISANY')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Warszawa, WAW, do Korea Południowa, KOR' })).toBeVisible();
    await expect(page.getByText('WARSZAWA → SEUL · 14.04.2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pomiń' })).toBeVisible();
    await page.locator('.flight-globe').click();

    await expect(page.getByRole('status')).toHaveText('WYLĄDOWANO · SEUL');
    await expect(page.locator('.flight-stamp')).toContainText('TRAVELEO · WIZYTA NR 1');
    await expect(page.locator('.flight-card')).toContainText(/Z WARSZAWY\s*7\s?7\d\d km/);
    await page.getByRole('link', { name: 'Gotowe' }).click();
    await expect(page).toHaveURL(/#\/passport$/);
    // The flight replaced the form in history, and leaving replaced the flight.
    await page.goBack();
    await expect(page).not.toHaveURL(/#\/(flight|trip)\//);
  });

  test('"Leć jeszcze raz" in the passport replays the flight to the end', async ({ page }) => {
    await mockNetwork(page);
    await seed(page, { trips: [{ id: 't1', iso: 'PT', region: 'Lizbona', from: '2023-09-09', lat: 38.72, lon: -9.14 }] });
    await page.goto('./#/passport');
    await page.getByRole('link', { name: 'Leć jeszcze raz: Portugalia, Lizbona' }).click();
    await expect(page).toHaveURL(/#\/flight\/t1$/);
    await expect(page.getByText('LOT JESZCZE RAZ')).toBeVisible();
    // No tap: the whole flight plays and ends with the stamp.
    await expect(page.getByRole('status')).toHaveText('WYLĄDOWANO · LIZBONA', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Pomiń' })).toHaveCount(0);
  });
});
