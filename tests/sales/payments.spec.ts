import { test, expect } from '../../src/fixtures/test';
import { createContact, createInvoice, createProduct, getInvoice, payInvoice } from '../../src/api/sales';
import { InvoiceSummaryPage, InvoicesPage } from '../../src/pages/sales.pages';

test.describe('Sales — payments', () => {
  test('register a full payment marks the invoice as paid', { tag: '@critical' }, async ({ appPage, api }) => {
    const customer = await createContact(api);
    const invoice = await createInvoice(api, customer, [{ product: await createProduct(api, { unitPrice: 50_000 }) }]);
    const summary = new InvoiceSummaryPage(appPage);

    await summary.goto(invoice);
    await summary.registerPayment();

    await summary.expectToast('Paiement enregistré avec succès');
    await expect(new InvoicesPage(appPage).row(invoice.invoiceNumber)).toContainText('Payé');
    const updated = await getInvoice(api, invoice.id);
    expect(updated.status).toBe('Paid');
    expect(updated.remainingBalance).toBe(0);
  });

  test('a partial payment leaves the invoice partially paid', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const invoice = await createInvoice(api, customer, [{ product: await createProduct(api, { unitPrice: 100_000 }) }]);
    const summary = new InvoiceSummaryPage(appPage);

    await summary.goto(invoice);
    await summary.registerPayment(40_000);

    await summary.expectToast('Paiement enregistré avec succès');
    const updated = await getInvoice(api, invoice.id);
    expect(updated.status).toBe('PartialPayment');
    expect(updated.remainingBalance).toBe(60_000);
    await expect(new InvoicesPage(appPage).row(invoice.invoiceNumber)).toContainText('Paiement partiel');
  });

  test('customer operations page lists a recorded payment', async ({ appPage, api }) => {
    const customer = await createContact(api);
    const invoice = await createInvoice(api, customer, [{ product: await createProduct(api) }]);
    const payment = (await payInvoice(api, invoice, customer)) as { paymentReference: string };

    await appPage.goto('/operations/gestiondesventes/operationsclients');
    await expect(appPage.getByText(payment.paymentReference).first()).toBeVisible();
  });
});
