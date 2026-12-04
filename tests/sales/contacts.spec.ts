import { test, expect } from '../../src/fixtures/test';
import { contactData, createContact, displayName } from '../../src/api/sales';
import { ContactsPage } from '../../src/pages/sales.pages';

test.describe('Sales — customers (contacts)', () => {
  test('create a customer from the contacts list', { tag: '@critical' }, async ({ appPage }) => {
    const contacts = new ContactsPage(appPage);
    const data = contactData();

    await contacts.goto();
    await contacts.create(data);

    await contacts.expectToast('Contact créé avec succès');
    await expect(contacts.row(`${data.firstName} ${data.lastName}`)).toBeVisible();
  });

  test('search filters the contact list', async ({ appPage, api }) => {
    const a = await createContact(api);
    const b = await createContact(api);
    const contacts = new ContactsPage(appPage);

    await contacts.goto();
    await contacts.filter(a.lastName);

    await expect(contacts.row(displayName(a))).toBeVisible();
    await expect(contacts.row(displayName(b))).toBeHidden();
  });

  test('create button stays disabled until required fields are filled', async ({ appPage }) => {
    const contacts = new ContactsPage(appPage);
    await contacts.goto();
    await appPage.getByRole('button', { name: 'Ajouter', exact: true }).click();

    await expect(appPage.getByRole('button', { name: 'Créer', exact: true })).toBeDisabled();
  });

  test('edit a customer', async ({ appPage, api }) => {
    const contact = await createContact(api);
    const contacts = new ContactsPage(appPage);

    await contacts.goto();
    await contacts.row(displayName(contact)).click();
    await appPage.getByRole('button', { name: 'Modifier' }).click();
    await appPage.getByRole('textbox', { name: 'Adresse' }).fill('Plateau, Abidjan');
    await appPage.getByRole('button', { name: /^(Enregistrer|Mettre à jour)$/ }).last().click();

    await expect(appPage.getByText('Plateau, Abidjan')).toBeVisible();
  });

  test('delete a customer', async ({ appPage, api }) => {
    const contact = await createContact(api);
    const contacts = new ContactsPage(appPage);

    await contacts.goto();
    await contacts.row(displayName(contact)).click();
    await appPage.getByRole('button', { name: 'Modifier' }).click();
    await appPage.getByRole('button', { name: 'Supprimer' }).click();
    await appPage.getByRole('dialog').getByRole('button', { name: /Supprimer|Confirmer|Oui/ }).click();

    await expect(contacts.row(displayName(contact))).toBeHidden();
  });
});
