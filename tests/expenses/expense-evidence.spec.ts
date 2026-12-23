import { test, expect } from '../../src/fixtures/test';
import { createExpense } from '../../src/api/sales';
import { uid } from '../../src/data/unique';
import { ExpenseEvidence, ExpenseValidationPage, ExpensesPage } from '../../src/pages/sales.pages';

test.describe('Expense evidence', () => {
  test('add and delete evidence from the summary of an unvalidated expense', async ({ appPage, api }) => {
    const expense = await createExpense(api, { description: `Papeterie ${uid(6)}` });
    const expenses = new ExpensesPage(appPage);
    const evidence = new ExpenseEvidence(appPage);
    const fileName = `facture-${uid(5)}.pdf`;

    await expenses.goto();
    await expenses.openSummary(expense.description);
    await evidence.upload(fileName);
    await expect(evidence.file(fileName)).toBeVisible();

    await evidence.delete(fileName);
    await expect(evidence.file(fileName)).toBeHidden();
  });

  test('evidence can still be added after validation but no longer deleted', async ({ page, createTenant, signInAs }) => {
    // Isolated tenant: the validation queue only holds this expense.
    const tenant = await createTenant();
    const api = await signInAs(tenant.account);
    const expense = await createExpense(api, { description: `Fournitures ${uid(6)}`, syscohadaCode: '6047' });
    const validation = new ExpenseValidationPage(page);
    const expenses = new ExpensesPage(page);
    const evidence = new ExpenseEvidence(page);
    const beforeValidation = `recu-${uid(5)}.pdf`;
    const afterValidation = `bon-livraison-${uid(5)}.pdf`;

    await validation.goto();
    await validation.expand(expense.description);
    await evidence.upload(beforeValidation);
    await expect(page.getByTestId('evidence-section').getByText(beforeValidation)).toBeVisible();
    await expect(evidence.deleteButton(beforeValidation)).toBeVisible();
    await validation.validate();

    await expenses.goto();
    await expenses.openSummary(expense.description);
    await expect(evidence.file(beforeValidation)).toBeVisible();
    await expect(evidence.deleteButton(beforeValidation)).toHaveCount(0);

    await evidence.upload(afterValidation);
    await expect(evidence.file(afterValidation)).toBeVisible();
    await expect(evidence.deleteButton(afterValidation)).toHaveCount(0);
  });
});
