import { expect, test } from '@playwright/test';
import { mockNetwork, seed } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test('the map colours visited and wished countries and opens a card on tap', async ({ page }) => {
  await seed(page, { statuses: [{ iso: 'KR', status: 'wish', score: null }], trips: [{ id: 't1', iso: 'PT', region: 'Lizbona', from: '2023-09-09' }] });
  await page.goto('./');
  await expect(page.locator('path[data-iso="PT"]')).toHaveClass(/visited/);
  await expect(page.locator('path[data-iso="KR"]')).toHaveClass(/wish/);
  await expect(page.getByText('/ 197 krajów')).toBeVisible();
  await page.locator('path[data-iso="FR"]').dispatchEvent('click');
  await expect(page).toHaveURL(/#\/country\/FR$/);
  await expect(page.getByRole('heading', { name: 'Francja' })).toBeVisible();
  await expect(page.locator('.outline-svg image')).toHaveAttribute('href', './flags/fr.svg');
});

test('search finds a country without Polish letters', async ({ page }) => {
  await page.goto('./#/countries');
  await page.getByLabel('Szukaj kraju').fill('slowenia');
  await page.getByRole('link', { name: /Słowenia/ }).click();
  await expect(page.getByRole('heading', { name: 'Słowenia' })).toBeVisible();
});

test.describe('zooming with a mouse wheel', () => {
  // Device scale 1, so wheel steps are not scaled down.
  test.use({ hasTouch: false, isMobile: false, deviceScaleFactor: 1, viewport: { width: 390, height: 844 } });

  test('zooming into the country under the crosshair opens its card', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.reticle-label')).toHaveText('Czechy');
    await page.mouse.move(195, 422);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(300);
    await page.mouse.wheel(0, -500);
    await expect(page).toHaveURL(/#\/country\/CZ$/);
  });
});
