import { test, expect } from '../src/fixtures/test';
import { createContact, createInvoice, createProduct, payInvoice } from '../src/api/sales';
import { DashboardPage } from '../src/pages/sales.pages';

test.describe('Dashboard', () => {
  test('revenue KPIs reflect issued and paid invoices', { tag: '@critical' }, async ({ page, createTenant, signInAs }) => {
    // Isolated tenant so the KPIs are deterministic.
    const tenant = await createTenant();
    const api = await signInAs(tenant.account);
    const customer = await createContact(api);
    const product = await createProduct(api, { unitPrice: 150_000 });
    const paid = await createInvoice(api, customer, [{ product }]);
    await createInvoice(api, customer, [{ product }], { dueInDays: 30 });
    await payInvoice(api, paid, customer);

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    // KPI cards use compact amounts (e.g. "300K XOF"); icon ligatures sit between label and value.
    const main = page.locator('body');
    await expect(main).toContainText(/Revenu du mois\D*300K XOF/);
    await expect(main).toContainText(/Montant encaissé\D*150K XOF/);
    await expect(main).toContainText(/Montant en attente\D*150K XOF/);
    await expect(main).toContainText(/Clients actifs\D*1/);
    await expect(page.getByRole('heading', { name: 'Meilleurs clients' })).toBeVisible();
    await expect(page.getByText(`payée par ${customer.firstName} ${customer.lastName}`)).toBeVisible();
  });

  test('empty tenant shows zero KPIs', async ({ page, createTenant, signInAs }) => {
    const tenant = await createTenant();
    await signInAs(tenant.account);

    await new DashboardPage(page).goto();
    await expect(page.getByText('Aucune donnée client disponible')).toBeVisible();
    await expect(page.getByText('Aucune activité récente')).toBeVisible();
  });
});
