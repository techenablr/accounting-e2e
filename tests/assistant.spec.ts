import { test, expect } from '../src/fixtures/test';
import { ROUTES } from '../src/pages/sales.pages';

test.describe('AI assistant', () => {
  // GenAI is not configured in the E2E stack, so only the UI shell is covered here.
  test('assistant page offers suggestions and enables sending once a prompt is typed', async ({ appPage }) => {
    await appPage.goto(ROUTES.assistant);
    await expect(appPage.getByRole('heading', { name: 'Comment puis-je vous aider ?' })).toBeVisible();
    await expect(appPage.getByRole('button', { name: /Comment comptabiliser une facture fournisseur/ })).toBeVisible();

    const send = appPage.getByRole('button', { name: 'Envoyer' });
    await expect(send).toBeDisabled();
    await appPage.getByRole('textbox', { name: 'Écrivez votre demande…' }).fill('Bonjour');
    await expect(send).toBeEnabled();
  });
});
