import { test, expect } from '../../src/fixtures/test';
import { login } from '../../src/api/auth';
import { ROUTES } from '../../src/pages/sales.pages';

test.describe('Settings', () => {
  test('account panel shows the signed-in user profile', async ({ appPage, workerAccount }) => {
    await appPage.goto(ROUTES.settings);
    await expect(appPage.getByRole('textbox', { name: 'Nom', exact: true })).toHaveValue(workerAccount.account.lastName);
    await expect(appPage.getByRole('textbox', { name: 'Prénoms' })).toHaveValue(workerAccount.account.firstName);
  });

  test('update the profile title', async ({ appPage }) => {
    await appPage.goto(ROUTES.settings);
    await appPage.getByRole('textbox', { name: 'Titre' }).fill('Directrice générale');
    await appPage.getByRole('button', { name: 'Enregistrer', exact: true }).click();

    await appPage.reload();
    await expect(appPage.getByRole('textbox', { name: 'Titre' })).toHaveValue('Directrice générale');
  });

  test('team panel lists the owner', async ({ appPage, workerAccount }) => {
    await appPage.goto(ROUTES.settings);
    await appPage.getByText('Équipe', { exact: true }).first().click();

    await expect(appPage.getByRole('button', { name: 'Inviter un membre' })).toBeVisible();
    await expect(appPage.getByText(workerAccount.account.email)).toBeVisible();
    await expect(appPage.getByText('Propriétaire').last()).toBeVisible();
  });

  test('change password from the security panel', async ({ page, createTenant, signInAs, anonApi }) => {
    // Own tenant: changing the worker account password would break the other tests of this worker.
    const tenant = await createTenant();
    await signInAs(tenant.account);
    const newPassword = 'Chang3d!Pass';

    await page.goto(ROUTES.settings);
    await page.getByText('Sécurité', { exact: true }).first().click();
    await page.getByRole('textbox', { name: 'Mot de passe actuel' }).fill(tenant.account.password);
    await page.getByRole('textbox', { name: 'Nouveau mot de passe', exact: true }).fill(newPassword);
    await page.getByRole('textbox', { name: 'Confirmation du nouveau mot de passe' }).fill(newPassword);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();

    await expect.poll(async () => {
      try {
        return !!(await login(anonApi, tenant.account.email, newPassword)).jwToken;
      } catch {
        return false;
      }
    }, { timeout: 15_000 }).toBe(true);
  });
});
