import { expect, test } from '@playwright/test';
import { mockNetwork, seed } from './helpers';

test('the profile waits for five own scores and suggests countries to score', async ({ page }) => {
  await mockNetwork(page);
  await seed(page, { statuses: [{ iso: 'PT', status: 'visited', score: null }, { iso: 'MT', status: 'visited', score: 10 }] });
  await page.goto('./#/passport');
  await expect(page.getByRole('link', { name: /Twój profil podróżnika/ })).toContainText('oceń jeszcze 4 kraje');
  await page.getByRole('link', { name: /Twój profil podróżnika/ }).click();
  await expect(page).toHaveURL(/#\/profile$/);
  await expect(page.getByText('Uczy się z 1 Twojej oceny')).toBeVisible();
  await expect(page.getByText('Oceń jeszcze 4 kraje', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Portugalia' })).toBeVisible();
});

test('the profile adjusts scores of countries the user has not scored, and can be switched off', async ({ page }) => {
  await mockNetwork(page);
  const scores: [string, number][] = [
    ['MT', 10],
    ['CY', 10],
    ['GR', 10],
    ['HR', 10],
    ['CZ', 4],
    ['HU', 5],
    ['SK', 4],
    ['AT', 6],
  ];
  await seed(page, { statuses: scores.map(([iso, score]) => ({ iso, status: 'visited' as const, score })) });
  await page.goto('./#/profile');
  await expect(page.getByText('Uczy się z 8 Twoich ocen')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Co lubisz, a czego nie' })).toBeVisible();
  const toggle = page.getByRole('switch', { name: 'Dopasowuj oceny do mnie' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  // The biggest change opens a card that shows the score "for you" and why.
  const first = page.locator('.change-row').first();
  const name = (await first.locator('b').textContent())!;
  await first.click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.locator('.score-stamp')).toContainText('DLA CIEBIE');
  const note = page.getByRole('link', { name: /Claude \d+ →.*Twój profil: / });
  await expect(note).toBeVisible();

  // A country the user scored keeps their own score, without the profile.
  await page.goto('./#/country/GR');
  await expect(page.locator('.score-stamp')).toHaveAttribute('aria-label', 'Ocena 10 na 10');
  await expect(page.locator('.profile-note')).toHaveCount(0);

  await page.goto('./#/profile');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.locator('.score-stamp')).not.toContainText('DLA CIEBIE');
  await expect(page.locator('.profile-note')).toHaveCount(0);
});
