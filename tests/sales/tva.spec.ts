import { test, expect } from '../../src/fixtures/test';
import { uid } from '../../src/data/unique';
import { ROUTES } from '../../src/pages/sales.pages';

test.describe('Sales — VAT rates (TVA)', () => {
  test('default Côte d’Ivoire VAT rates are seeded for a new tenant', async ({ appPage }) => {
    await appPage.goto(ROUTES.tva);
    for (const rate of ['TVA', 'TVAB', 'TVAC', 'TVAD']) {
      await expect(appPage.getByText(rate, { exact: true }).first()).toBeVisible();
    }
    await expect(appPage.getByText('18 %')).toBeVisible();
  });

  test('add a custom VAT rate', async ({ appPage }) => {
    const title = `TVA-E2E-${uid(4).toUpperCase()}`;
    await appPage.goto(ROUTES.tva);
    await appPage.getByRole('button', { name: 'Ajouter' }).click();

    const save = appPage.getByRole('button', { name: 'Enregistrer', exact: true });
    await expect(save).toBeDisabled();
    await appPage.getByRole('textbox', { name: 'Libellé' }).fill(title);
    await appPage.getByRole('spinbutton', { name: 'Taux (%)' }).fill('5');
    await save.click();

    await expect(appPage.getByText(title, { exact: true })).toBeVisible();
  });
});
