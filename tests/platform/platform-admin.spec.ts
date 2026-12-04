import { test, expect } from '../../src/fixtures/test';
import { env } from '../../src/support/env';
import { SignInPage } from '../../src/pages/auth.pages';

test.describe('Platform (super) admin', () => {
  // A single shared platform-admin user can only hold one live session (security stamp rotation):
  // run serially and in one browser project only.
  test.describe.configure({ mode: 'serial' });
  // eslint-disable-next-line playwright/no-skipped-test -- conditional skip by browser, intentional
  test.skip(({ browserName }) => browserName !== 'chromium', 'Shared platform-admin session — Chromium only');

  test.beforeEach(async ({ page }) => {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(env.platformAdmin.email, env.platformAdmin.password);
    await expect(page).not.toHaveURL(/\/sign-in/);
  });

  test('tenants list contains a test tenant', async ({ page, workerAccount }) => {
    await page.goto('/platform/tenants');
    await expect(page.getByText(workerAccount.account.organizationName).first()).toBeVisible({ timeout: 15_000 });
  });

  test('plans list contains the E2E subscription plan', async ({ page }) => {
    await page.goto('/platform/plans');
    await expect(page.getByText(env.planName).first()).toBeVisible();
  });
});

test.describe('Platform area access control', () => {
  test('regular tenant owner cannot access the platform area', async ({ appPage }) => {
    await appPage.goto('/platform/tenants');
    await expect(appPage).not.toHaveURL(/\/platform\/tenants/);
  });
});
