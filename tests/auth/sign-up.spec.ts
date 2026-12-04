import { test, expect } from '../../src/fixtures/test';
import { newAccount } from '../../src/api/auth';
import { OnboardingPage, SignUpPage } from '../../src/pages/auth.pages';

test.describe('Authentication — sign up', () => {
  test('new business signs up, verifies OTP, completes profile and reaches the dashboard', { tag: '@critical' }, async ({ page, bootstrap }) => {
    const account = newAccount(bootstrap.planId, 'REGULAR_BUSINESS', 'signup');
    const signUp = new SignUpPage(page);

    await signUp.goto(bootstrap.planId);
    await signUp.fill(account);
    await signUp.submit();
    await signUp.confirmWithOtp(account.email);

    // Free plan → payment step is skipped automatically.
    const onboarding = new OnboardingPage(page);
    await onboarding.expectLoaded();
    await onboarding.completeBusinessProfile(account.organizationName);

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeVisible();
  });

  test('wrong OTP code is rejected', async ({ page, bootstrap }) => {
    const account = newAccount(bootstrap.planId, 'REGULAR_BUSINESS', 'badotp');
    const signUp = new SignUpPage(page);

    await signUp.goto(bootstrap.planId);
    await signUp.fill(account);
    await signUp.submit();
    await page.locator('#otp').fill('000000');
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.locator('fuse-alert')).toContainText('mauvais code');
  });

  test('e-mail already in use is reported', async ({ page, bootstrap, workerAccount }) => {
    const account = { ...newAccount(bootstrap.planId), email: workerAccount.account.email };
    const signUp = new SignUpPage(page);

    await signUp.goto(bootstrap.planId);
    await signUp.fill(account);
    await page.getByRole('button', { name: 'Créer un compte' }).click();

    await expect(page.locator('fuse-alert')).toBeVisible();
    await expect(page.locator('#otp')).toBeHidden();
  });

  test('sign-up without a plan redirects to 404', async ({ page }) => {
    await page.goto('/sign-up');
    await expect(page).toHaveURL(/\/404/);
  });
});
