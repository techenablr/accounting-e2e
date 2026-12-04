import { test, expect } from '../../src/fixtures/test';

test.describe('Public pages', () => {
  test('pricing page loads for business accounts', async ({ page }) => {
    await page.goto('/plans?type=REGULAR_BUSINESS');
    await expect(page.getByRole('heading', { name: 'TARIFICATION' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Facturation mensuelle' })).toBeVisible();
  });

  test('monthly billing lists the free test plan', async ({ page }) => {
    await page.goto('/plans?type=REGULAR_BUSINESS');
    await page.getByRole('button', { name: 'Facturation mensuelle' }).click();
    await expect(page.getByText(process.env.E2E_PLAN_NAME || 'E2E Tout inclus').first()).toBeVisible();
  });

  test('unknown route shows the 404 page', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page).toHaveURL(/\/(404|sign-in)/);
  });

  test('sign-in page links to sign-up', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.getByRole('link', { name: /S’inscrire/ })).toHaveAttribute('href', /\/plans\?type=REGULAR_BUSINESS/);
  });
});
