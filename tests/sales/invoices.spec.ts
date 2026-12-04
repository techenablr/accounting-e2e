import { test, expect } from '../../src/fixtures/test';
import { createContact, createInvoice, createProduct, createQuote, displayName, getInvoice } from '../../src/api/sales';
import { frAmount } from '../../src/pages/app-shell';
import { InvoiceSummaryPage, InvoicesPage, QuoteSummaryPage } from '../../src/pages/sales.pages';

test.describe('Sales — invoices (factures)', () => {
  test('create and issue an invoice', { tag: '@critical' }, async ({ appPage, api }) => {
    const customer = await createContact(api);
    const product = await createProduct(api, { unitPrice: 120_000 });
    const invoices = new InvoicesPage(appPage);

    await invoices.goto();
    await invoices.startNew();
    await invoices.form.selectCustomer(customer.lastName, displayName(customer));
    await invoices.form.addLine(product.name);
    await invoices.form.save();

    await invoices.expectToast('Facture créé avec succès');
    const row = invoices.rowByCustomer(displayName(customer));
    await expect(row).toContainText(frAmount(120_000));
    await expect(row).toContainText('Émis');
  });

  test('convert an accepted quote into an invoice', { tag: '@critical' }, async ({ appPage, api }) => {
    const customer = await createContact(api);
    const quote = await createQuote(api, customer, [{ product: await createProduct(api, { unitPrice: 30_000 }), quantity: 3 }]);
    const quoteSummary = new QuoteSummaryPage(appPage);
    const invoices = new InvoicesPage(appPage);

    await quoteSummary.goto(quote);
    await quoteSummary.accept(displayName(customer));
    await quoteSummary.convertToInvoice();
    await invoices.form.save();

    await invoices.expectToast('Facture créé avec succès');
    await invoices.goto();
    await expect(invoices.rowByCustomer(displayName(customer))).toContainText(frAmount(90_000));
  });

  test('download the invoice PDF', { tag: '@critical' }, async ({ appPage, api }) => {
    const customer = await createContact(api);
    const invoice = await createInvoice(api, customer, [{ product: await createProduct(api) }]);
    const summary = new InvoiceSummaryPage(appPage);

    await summary.goto(invoice);
    const response = await summary.downloadPdf();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    expect((await response.body()).subarray(0, 4).toString()).toBe('%PDF');
  });

  test('invoice save is disabled without customer and product', async ({ appPage }) => {
    const invoices = new InvoicesPage(appPage);
    await invoices.goto();
    await invoices.startNew();

    await expect(invoices.form.saveButton).toBeDisabled();
  });

  test('cancelling the save confirmation keeps the invoice unsaved', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const product = await createProduct(api);
    const invoices = new InvoicesPage(appPage);

    await invoices.goto();
    await invoices.startNew();
    await invoices.form.selectCustomer(customer.lastName, displayName(customer));
    await invoices.form.addLine(product.name);
    await invoices.form.saveButton.click();
    await appPage.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();

    await expect(appPage).toHaveURL(/\/factures\/new/);
    await expect(invoices.rowByCustomer(displayName(customer))).toHaveCount(0);
  });

  test('invoice summary shows the remaining balance', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const invoice = await createInvoice(api, customer, [{ product: await createProduct(api, { unitPrice: 40_000 }), quantity: 2 }]);
    const summary = new InvoiceSummaryPage(appPage);

    await summary.goto(invoice);

    await expect(summary.heading).toContainText(invoice.invoiceNumber);
    await expect(appPage.getByText(frAmount(80_000)).first()).toBeVisible();
    expect((await getInvoice(api, invoice.id)).remainingBalance).toBe(80_000);
  });
});
