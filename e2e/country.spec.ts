import { expect, test } from '@playwright/test';
import { mockNetwork } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockNetwork(page);
});

test('the card shows the score, cities, costs and dishes', async ({ page }) => {
  await page.goto('./#/country/KR');
  await expect(page.getByRole('heading', { name: 'Korea Południowa' })).toBeVisible();
  await expect(page.getByLabel('Ocena 10 na 10')).toBeVisible();
  await expect(page.locator('.outline-svg')).toContainText('SEUL ★');
  await expect(page.locator('.outline-svg')).toContainText('BUSAN');
  await expect(page.getByText('Bibimbap')).toBeVisible();
  await expect(page.locator('.cost-row b')).toHaveText('+20%');
});

test('wish list and own score feed the stats', async ({ page }) => {
  await page.goto('./#/country/MA');
  await page.getByRole('button', { name: 'Chcę jechać' }).click();
  await expect(page.getByRole('button', { name: 'Na liście ✓' })).toBeVisible();
  await page.getByRole('button', { name: 'Zmień moją ocenę' }).click();
  await page.getByRole('group', { name: 'Twoja ocena' }).getByRole('button', { name: '6', exact: true }).click();
  await expect(page.getByLabel('Ocena 6 na 10')).toBeVisible();
  await expect(page.getByText('Czy pojechać · Twoja ocena')).toBeVisible();
  await page.getByRole('link', { name: 'Statystyki', exact: true }).click();
  await expect(page.getByRole('link', { name: /MAROKO.*6\/10/ })).toBeVisible();
});

test('the details screen has all 16 facts with the live exchange rate', async ({ page }) => {
  await page.goto('./#/country/KR/info');
  await expect(page.getByRole('heading', { name: 'Przed wyjazdem' })).toBeVisible();
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16]) {
    await expect(page.getByText(new RegExp(`^${n} · `))).toBeVisible();
  }
  await expect(page.getByText(/^11-12 · /)).toBeVisible();
  await expect(page.getByText(/1 zł ≈ 370 KRW · NBP, 16\.12\.2026/)).toBeVisible();
  await expect(page.getByText('Paszport i zezwolenie K-ETA')).toBeVisible();
});
