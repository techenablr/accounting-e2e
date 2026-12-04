import { test, expect } from '../../src/fixtures/test';
import { testEmail } from '../../src/data/email';
import { SignInPage } from '../../src/pages/auth.pages';
import { ROUTES } from '../../src/pages/sales.pages';

test.describe('Authentication — sign in', () => {
  test('owner signs in with valid credentials and lands on the dashboard', { tag: '@critical' }, async ({ page, workerAccount }) => {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(workerAccount.account.email, workerAccount.account.password);

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeVisible();
  });

  test('anonymous visitor is redirected to sign-in from a protected page', { tag: '@critical' }, async ({ page }) => {
    await page.goto(ROUTES.invoices);
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(new SignInPage(page).submit).toBeVisible();
  });

  test('wrong password is rejected with an error message', async ({ page, workerAccount }) => {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(workerAccount.account.email, 'Wrong!Passw0rd');

    await expect(signIn.alert).toBeVisible();
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test('unknown e-mail is rejected', async ({ page }) => {
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.signIn(testEmail('nobody'), 'Whatever!123');

    await expect(signIn.alert).toBeVisible();
  });

  test('signed-in user can sign out', async ({ appPage }) => {
    await appPage.goto('/sign-out');
    await expect(appPage.getByText('Vous vous êtes déconnecté')).toBeVisible();
    await appPage.getByRole('link', { name: 'connexion' }).click();
    await expect(appPage).toHaveURL(/\/sign-in/);

    await appPage.goto(ROUTES.dashboard);
    await expect(appPage).toHaveURL(/\/sign-in/);
  });
});
