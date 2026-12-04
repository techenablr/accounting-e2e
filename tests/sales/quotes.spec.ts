import { test, expect } from '../../src/fixtures/test';
import { createContact, createProduct, createQuote, displayName } from '../../src/api/sales';
import { frAmount } from '../../src/pages/app-shell';
import { QuoteSummaryPage, QuotesPage } from '../../src/pages/sales.pages';

test.describe('Sales — quotes (devis)', () => {
  test('create a quote with two lines and correct total', { tag: '@critical' }, async ({ appPage, api }) => {
    const customer = await createContact(api);
    const p1 = await createProduct(api, { unitPrice: 50_000 });
    const p2 = await createProduct(api, { unitPrice: 20_000 });
    const quotes = new QuotesPage(appPage);

    await quotes.goto();
    await quotes.startNew();
    await quotes.form.selectCustomer(customer.lastName, displayName(customer));
    await quotes.form.addLine(p1.name);
    await quotes.form.addLine(p2.name, 2);
    await expect(appPage.getByText(frAmount(90_000)).first()).toBeVisible();
    await quotes.form.save();

    await quotes.expectToast('Devis créé avec succès');
    await expect(quotes.rowByCustomer(displayName(customer))).toContainText(frAmount(90_000));
    await expect(quotes.rowByCustomer(displayName(customer))).toContainText('En attente');
  });

  test('save is disabled without a customer and a product line', async ({ appPage }) => {
    const quotes = new QuotesPage(appPage);
    await quotes.goto();
    await quotes.startNew();

    await expect(quotes.form.saveButton).toBeDisabled();
  });

  test('accept a quote', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const quote = await createQuote(api, customer, [{ product: await createProduct(api) }]);
    const summary = new QuoteSummaryPage(appPage);

    await summary.goto(quote);
    await summary.accept(displayName(customer));

    await expect(summary.statusGroup.getByRole('button', { name: 'Facturer' })).toBeVisible();
  });

  test('reject a quote', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const quote = await createQuote(api, customer, [{ product: await createProduct(api) }]);
    const summary = new QuoteSummaryPage(appPage);

    await summary.goto(quote);
    await summary.reject(displayName(customer));

    await expect(appPage.getByText('Rejeté').first()).toBeVisible();
  });

  test('download a quote PDF', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const quote = await createQuote(api, customer, [{ product: await createProduct(api) }]);
    const summary = new QuoteSummaryPage(appPage);

    await summary.goto(quote);
    await summary.openMoreOptions();
    const [response] = await Promise.all([
      appPage.waitForResponse((r) => r.url().includes('/Quote/DownloadQuotePdf')),
      appPage.getByRole('menuitem', { name: 'Télécharger' }).click(),
    ]);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
  });
});
