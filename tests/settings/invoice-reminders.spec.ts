import { test, expect } from '../../src/fixtures/test';
import { ApiClient } from '../../src/api/api-client';
import { login } from '../../src/api/auth';
import {
  REMINDER_SETTINGS_URL,
  changeReminderMode,
  getReminderSettings,
  getReminderState,
  holdRemindersUntilTomorrow,
} from '../../src/api/reminders';
import { Contact, createContact, createInvoice, createProduct, displayName } from '../../src/api/sales';
import { AppShell } from '../../src/pages/app-shell';
import { ContactsPage, InvoiceSummaryPage } from '../../src/pages/sales.pages';

/** Overdue, unpaid invoice (due 10 days ago). */
async function overdueInvoice(api: ApiClient, customer?: Contact) {
  const contact = customer ?? (await createContact(api));
  const invoice = await createInvoice(api, contact, [{ product: await createProduct(api) }], { dueInDays: -10 });
  return { contact, invoice };
}

test.describe('Invoice reminder automation', () => {
  // Reminder settings are tenant-wide: every test that changes them uses its own tenant.

  test('configure the escalation schedule and preview a template', async ({ page, createTenant, signInAs }) => {
    const tenant = await createTenant();
    const api = await signInAs(tenant.account);
    const shell = new AppShell(page);

    await page.goto(REMINDER_SETTINGS_URL);
    await expect(page.getByRole('heading', { name: 'Relances des factures impayées' })).toBeVisible();

    await page.getByRole('spinbutton', { name: 'Niveau 2 · Relance' }).fill('10');
    await page.getByRole('button', { name: 'Enregistrer le calendrier' }).click();
    await shell.expectToast('Calendrier des relances enregistré.');
    await expect.poll(async () => (await getReminderSettings(api)).level2OffsetDays).toBe(10);

    const body = page.getByRole('textbox', { name: 'Message' });
    await body.fill('Bonjour {{client}}');
    await expect(page.getByTestId('template-errors')).toContainText('{{client}}');
    await expect(page.getByRole('button', { name: 'Enregistrer le modèle' })).toBeDisabled();

    await body.fill('Bonjour ');
    await body.press('End');
    await page.getByRole('button', { name: 'Nom du client' }).click();
    await expect(body).toHaveValue('Bonjour {{nom_client}}');

    await page.getByRole('button', { name: 'Aperçu' }).click();
    await expect(page.getByTestId('template-preview')).toContainText('Bonjour Société Exemple SARL');

    await page.getByRole('button', { name: 'Enregistrer le modèle' }).click();
    await shell.expectToast('Modèle enregistré.');
    // Users see French placeholders; the server keeps its own parameter names.
    await expect(body).toHaveValue('Bonjour {{nom_client}}');
  });

  test('first enable can exclude existing unpaid invoices', async ({ page, createTenant, signInAs }) => {
    // Waits for the per-minute reconciliation worker to plan the new invoice.
    test.setTimeout(180_000);
    const tenant = await createTenant();
    const api = await signInAs(tenant.account);
    const shell = new AppShell(page);
    const existing = await overdueInvoice(api);

    await page.goto(REMINDER_SETTINGS_URL);
    await page.getByTestId('reminder-mode-card').getByRole('button', { name: 'Activer' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('1 facture(s) impayée(s) existent déjà');
    await dialog.getByTestId('exclude-existing').click();
    await dialog.getByRole('button', { name: 'Activer', exact: true }).click();

    await shell.expectToast('Relances automatiques activées.');
    await expect(page.getByText('1 facture(s) impayée(s) exclue(s) des relances')).toBeVisible();
    const excluded = await getReminderState(api, existing.invoice.id);
    expect(excluded.enrollment).toBe('Excluded');
    expect(excluded.reminders).toHaveLength(0);

    // Invoices created afterwards are enrolled and get their first level from the reconciliation worker.
    const created = await overdueInvoice(api, existing.contact);
    await expect
      .poll(async () => (await getReminderState(api, created.invoice.id)).reminders.some((r) => r.kind === 'Automated' && r.level === 1), {
        timeout: 120_000,
        intervals: [2_000, 5_000],
      })
      .toBe(true);

    await page.getByRole('button', { name: 'Inscrire les factures exclues' }).click();
    await shell.expectToast('1 facture(s) inscrite(s) aux relances.');
    await expect.poll(async () => (await getReminderState(api, existing.invoice.id)).enrollment).toBe('Enrolled');
  });

  test('invoice panel shows the next reminder and turning the invoice off cancels it', async ({ page, createTenant, signInAs }) => {
    const tenant = await createTenant();
    const api = await signInAs(tenant.account);
    await holdRemindersUntilTomorrow(api);
    const { invoice, contact } = await overdueInvoice(api);
    await changeReminderMode(api, 'Enabled', true);
    await expect.poll(async () => (await getReminderState(api, invoice.id)).nextReminder?.level).toBe(1);

    const summary = new InvoiceSummaryPage(page);
    await summary.goto(invoice);
    await page.getByRole('button', { name: 'Relances', exact: true }).click();
    const panel = page.getByTestId('invoice-reminders-panel');
    await expect(panel.getByTestId('next-reminder')).toContainText('Niveau 1 · Rappel amical');
    await expect(panel.getByTestId('reminder-recipient')).toHaveText(contact.emails[0].email);

    await panel.getByRole('switch', { name: 'Relances automatiques pour cette facture' }).click();

    await expect(panel.getByTestId('reminder-history-item').first()).toContainText('Annulée');
    await expect(panel.getByTestId('reminder-history-item').first()).toContainText('Relances désactivées pour cette facture');
    const state = await getReminderState(api, invoice.id);
    expect(state.automationEnabled).toBe(false);
    expect(state.reminders.find((r) => r.kind === 'Automated')?.cancellationReason).toBe('InvoiceDisabled');

    // A manual reminder is still possible and never consumes an automated level.
    await panel.getByRole('button', { name: 'Envoyer une relance maintenant' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.getByTestId('reminder-history-item').filter({ hasText: 'Relance manuelle' })).toBeVisible();
    expect((await getReminderState(api, invoice.id)).reminders.filter((r) => r.kind === 'Automated')).toHaveLength(1);
  });

  test('customer default is inherited by new invoices and can be applied to existing ones', async ({ appPage, api }) => {
    const { contact, invoice } = await overdueInvoice(api);
    expect((await getReminderState(api, invoice.id)).automationEnabled).toBe(true);
    const contacts = new ContactsPage(appPage);

    await contacts.goto();
    await contacts.row(displayName(contact)).click();
    await appPage.getByRole('button', { name: 'Modifier' }).click();
    await appPage.getByRole('switch', { name: 'Relances automatiques par défaut' }).click();
    await appPage.getByRole('button', { name: /^(Enregistrer|Mettre à jour)$/ }).last().click();

    const dialog = appPage.getByRole('dialog');
    await expect(dialog).toContainText('1 facture(s) impayée(s) existante(s)');
    await dialog.getByRole('button', { name: 'Appliquer aux factures existantes' }).click();
    await contacts.expectToast('1 facture(s) mise(s) à jour.');

    expect((await getReminderState(api, invoice.id)).automationEnabled).toBe(false);
    const later = await overdueInvoice(api, contact);
    expect((await getReminderState(api, later.invoice.id)).automationEnabled).toBe(false);
  });

  test('reminder data is not visible to other tenants', async ({ api, createTenant, anonApi }) => {
    const { invoice } = await overdueInvoice(api);
    const other = await createTenant();
    const auth = await login(anonApi, other.account.email, other.account.password);
    const otherApi = anonApi.withToken(() => auth.jwToken);

    const { status, body } = await otherApi.raw<{ success?: boolean }>('GET', 'InvoiceReminder/GetInvoiceReminderState', {
      params: { invoiceId: invoice.id },
    });

    expect(status >= 400 || body?.success === false).toBe(true);
  });
});
