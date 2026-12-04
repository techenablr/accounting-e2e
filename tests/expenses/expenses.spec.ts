import { test, expect } from '../../src/fixtures/test';
import { createExpense } from '../../src/api/sales';
import { uid } from '../../src/data/unique';
import { ExpensesPage } from '../../src/pages/sales.pages';

test.describe('Expenses', () => {
  test('record a manual expense', { tag: '@critical' }, async ({ appPage }) => {
    const expenses = new ExpensesPage(appPage);
    const description = `Ramettes papier ${uid(5)}`;

    await expenses.goto();
    await expenses.createManual({ amount: 25_000, description });

    await expenses.expectToast('La dépense a été enregistrée');
    await expect(expenses.row(description)).toContainText(/25[\s\u00a0\u202f]?000/);
    await expect(expenses.row(description)).toContainText('Espèces');
  });

  test('search finds an expense by description', async ({ appPage, api }) => {
    const keep = await createExpense(api, { description: `Carburant ${uid(6)}` });
    const other = await createExpense(api, { description: `Loyer ${uid(6)}` });
    const expenses = new ExpensesPage(appPage);

    await expenses.goto();
    await appPage.getByRole('textbox', { name: 'Rechercher des dépenses' }).fill(keep.description);

    await expect(expenses.row(keep.description)).toBeVisible();
    await expect(expenses.row(other.description)).toBeHidden();
  });

  test('delete an expense', async ({ appPage, api }) => {
    const expense = await createExpense(api);
    const expenses = new ExpensesPage(appPage);

    await expenses.goto();
    await expenses.row(expense.description).getByRole('button', { name: 'Supprimer la dépense' }).click();
    await appPage.getByRole('dialog').getByRole('button', { name: /Supprimer|Confirmer|Oui/ }).click();

    await expect(expenses.row(expense.description)).toBeHidden();
  });

  test('cannot save an expense without required fields', async ({ appPage }) => {
    const expenses = new ExpensesPage(appPage);
    await expenses.goto();
    await appPage.getByRole('button', { name: 'Enregistrer une dépense' }).click();
    await appPage.getByRole('button', { name: 'Formulaire de dépense' }).click();

    await expect(appPage.getByRole('button', { name: 'Enregistrer la dépense' })).toBeDisabled();
  });
});
