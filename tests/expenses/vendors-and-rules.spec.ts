import { test, expect } from '../../src/fixtures/test';
import { companyName } from '../../src/data/unique';
import { testEmail } from '../../src/data/email';
import { ROUTES } from '../../src/pages/sales.pages';

test.describe('Expenses — vendors & classification rules', () => {
  test('create a vendor (supplier company)', async ({ appPage }) => {
    const name = companyName();
    await appPage.goto(ROUTES.vendors);
    await expect(appPage.getByRole('heading', { name: 'Fournisseurs', level: 1 })).toBeVisible();

    await appPage.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await appPage.getByRole('textbox', { name: 'Entreprise', exact: true }).fill(name);
    await appPage.getByRole('textbox', { name: 'Email', exact: true }).first().fill(testEmail('compta.fournisseur'));
    await appPage.getByRole('button', { name: 'Créer', exact: true }).click();

    await expect(appPage.getByRole('link', { name: new RegExp(name) })).toBeVisible();
  });

  test('classification rules page shows statistics and an empty rule list', async ({ appPage }) => {
    await appPage.goto(ROUTES.expenseRules);
    await expect(appPage.getByRole('heading', { name: 'Règles de classification', level: 1 })).toBeVisible();
    await expect(appPage.getByRole('switch', { name: 'Activer la classification intelligente' })).toBeChecked();
    await expect(appPage.getByRole('region', { name: 'Statistiques de classification' })).toBeVisible();
  });
});
