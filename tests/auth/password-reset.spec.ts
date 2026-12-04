import { test, expect } from '../../src/fixtures/test';
import { login } from '../../src/api/auth';
import { readLatestOtp } from '../../src/support/otp';
import { SignInPage } from '../../src/pages/auth.pages';

test.describe('Authentication — password recovery', () => {
  test('user resets a forgotten password with the e-mailed code', async ({ page, createTenant, anonApi }) => {
    const tenant = await createTenant();
    const newPassword = 'N3w!Passw0rd';

    await page.goto('/forgot-password');
    await page.locator('#email').fill(tenant.account.email);
    await page.getByRole('button', { name: /Envoyez-moi l’email/ }).click();

    await page.locator('#otp').fill(await readLatestOtp(tenant.account.email));
    await page.getByRole('button', { name: 'Continuer' }).click();

    await page.locator('#password').fill(newPassword);
    await page.locator('#password-confirm').fill(newPassword);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();

    await expect
      .poll(async () => login(anonApi, tenant.account.email, newPassword).then(() => true, () => false), { timeout: 15_000 })
      .toBe(true);

    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(tenant.account.email, newPassword);
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
