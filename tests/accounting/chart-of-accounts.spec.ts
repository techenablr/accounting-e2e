import { Page } from '@playwright/test';
import { test, expect } from '../../src/fixtures/test';
import { ROUTES } from '../../src/pages/sales.pages';

/** The chart has ~1,300 SYSCOHADA accounts; the first render can be slow (notably in Firefox). */
async function openChart(page: Page): Promise<void> {
  await page.goto(ROUTES.chartOfAccounts);
  await expect(page.getByRole('button', { name: 'Développer Capital' })).toBeVisible({ timeout: 60_000 });
}

test.describe('Accounting — chart of accounts', () => {
  test('SYSCOHADA chart of accounts is available', async ({ appPage }) => {
    await openChart(appPage);
    await expect(appPage.getByText(/comptes affichables/)).toBeVisible();
    await expect(appPage.getByRole('region', { name: 'Résumé des soldes du plan comptable' })).toBeVisible();
  });

  test('expanding a root account shows its sub-accounts', async ({ appPage }) => {
    await openChart(appPage);
    const before = await appPage.getByRole('button', { name: /^Actions pour / }).count();
    await appPage.getByRole('button', { name: 'Développer Capital' }).click();

    await expect.poll(() => appPage.getByRole('button', { name: /^Actions pour / }).count()).toBeGreaterThan(before);
  });

  test('search filters accounts', async ({ appPage }) => {
    await openChart(appPage);
    await appPage.getByRole('textbox', { name: 'Rechercher des comptes' }).fill('Fournisseurs');

    await expect(appPage.getByText(/Fournisseurs/).first()).toBeVisible();
    await expect(appPage.getByRole('button', { name: 'Développer Capital' })).toBeHidden();
  });
});
