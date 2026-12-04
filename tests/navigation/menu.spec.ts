import { test, expect } from '../../src/fixtures/test';
import { ROUTES } from '../../src/pages/sales.pages';

const pages: Array<{ link: string; url: RegExp; visible: (p: import('@playwright/test').Page) => import('@playwright/test').Locator }> = [
  { link: 'Tableau de bord', url: /\/dashboard/, visible: (p) => p.getByRole('heading', { name: 'Tableau de bord', level: 1 }) },
  { link: 'Opérations clients', url: /operationsclients/, visible: (p) => p.getByRole('button', { name: 'Nouvelle opération' }) },
  { link: 'Devis', url: /\/devis/, visible: (p) => p.getByRole('button', { name: 'Créer un devis' }) },
  { link: 'Factures', url: /\/factures/, visible: (p) => p.getByRole('button', { name: 'Créer une facture' }) },
  { link: 'Clients', url: /\/clients/, visible: (p) => p.getByRole('textbox', { name: 'Rechercher un contact' }) },
  { link: 'Produits et Services', url: /produitsetservices/, visible: (p) => p.getByRole('textbox', { name: 'Rechercher des produits' }) },
  { link: 'Dépenses', url: /\/operations\/expenses$/, visible: (p) => p.getByRole('heading', { name: 'Dépenses', level: 1 }) },
  { link: 'Fournisseurs', url: /\/operations\/vendor/, visible: (p) => p.getByRole('heading', { name: 'Fournisseurs', level: 1 }) },
  { link: 'Règles de classification', url: /\/regles/, visible: (p) => p.getByRole('heading', { name: 'Règles de classification' }) },
  { link: 'Plan comptable', url: /chartofaccounts/, visible: (p) => p.getByRole('textbox', { name: 'Rechercher des comptes' }) },
  { link: 'Paramètres', url: /\/parametres/, visible: (p) => p.getByRole('textbox', { name: 'Titre' }) },
  { link: 'Assistant IA', url: /\/assistant/, visible: (p) => p.getByRole('heading', { name: 'Assistant IA', level: 1 }) },
];

test.describe('Navigation — every menu entry opens its page', () => {
  for (const entry of pages) {
    test(`menu "${entry.link}"`, async ({ appPage }) => {
      const serverErrors: string[] = [];
      appPage.on('response', (r) => {
        // GenAI is intentionally not configured in the E2E stack.
        if (r.url().includes('/api/') && !r.url().includes('/GenAiChat/') && r.status() >= 500) {
          serverErrors.push(`${r.status()} ${r.url()}`);
        }
      });

      await appPage.goto(ROUTES.dashboard);
      await appPage.getByRole('link', { name: entry.link, exact: true }).click();

      await expect(appPage).toHaveURL(entry.url);
      await expect(entry.visible(appPage)).toBeVisible();
      await expect(appPage).not.toHaveURL(/\/(403|404|sign-in)/);
      expect(serverErrors).toEqual([]);
    });
  }
});
