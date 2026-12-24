import { expect, Locator, Page } from '@playwright/test';
import { AppShell } from './app-shell';

export const ROUTES = {
  dashboard: '/dashboard',
  customerOperations: '/operations/gestiondesventes/operationsclients',
  quotes: '/operations/gestiondesventes/devis',
  invoices: '/operations/gestiondesventes/factures',
  contacts: '/operations/gestiondesventes/clients',
  products: '/operations/gestiondesventes/produitsetservices',
  tva: '/operations/gestiondesventes/tva',
  expenses: '/operations/expenses',
  expenseRules: '/operations/expenses/regles',
  expenseValidation: '/operations/expenses/validation',
  vendors: '/operations/vendor',
  chartOfAccounts: '/accounting/chartofaccounts',
  settings: '/parametres',
  assistant: '/assistant',
} as const;

export class ContactsPage extends AppShell {
  readonly search = this.page.getByRole('textbox', { name: 'Rechercher un contact' });

  async goto(): Promise<void> {
    await this.page.goto(ROUTES.contacts);
    await expect(this.search).toBeVisible();
  }

  row(name: string | RegExp): Locator {
    return this.page.getByRole('link', { name });
  }

  async create(c: { firstName: string; lastName: string; email: string }): Promise<void> {
    await this.page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await this.page.getByRole('textbox', { name: 'Nom', exact: true }).fill(c.lastName);
    await this.page.getByRole('textbox', { name: 'Prénoms' }).fill(c.firstName);
    await this.page.getByRole('textbox', { name: 'Email', exact: true }).first().fill(c.email);
    await this.page.getByRole('button', { name: 'Créer', exact: true }).click();
  }

  async filter(query: string): Promise<void> {
    await this.search.fill(query);
  }
}

export class ProductsPage extends AppShell {
  readonly search = this.page.getByRole('textbox', { name: 'Rechercher des produits' });

  async goto(): Promise<void> {
    await this.page.goto(ROUTES.products);
    await expect(this.search).toBeVisible();
  }

  row(name: string): Locator {
    return this.page.getByRole('button', { name: `Modifier le produit ${name}` });
  }

  async create(p: { name: string; unitPrice: number; tva?: string }): Promise<void> {
    await this.page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await this.page.getByRole('textbox', { name: 'Nom', exact: true }).fill(p.name);
    await this.page.getByRole('spinbutton', { name: 'Prix unitaire' }).fill(String(p.unitPrice));
    if (p.tva) await this.selectOption('TVA pour vente', p.tva);
    await this.page.getByRole('button', { name: 'Créer', exact: true }).click();
  }
}

/** Shared create/edit form used by quotes and invoices (same layout). */
export class SalesDocumentForm extends AppShell {
  constructor(
    page: Page,
    private readonly forLabel: 'Devis pour' | 'Facture pour',
  ) {
    super(page);
  }

  readonly saveButton = this.page.getByRole('button', { name: 'Enregistrer', exact: true });

  async selectCustomer(searchText: string, displayName: string): Promise<void> {
    await this.autocomplete(this.page.getByRole('combobox', { name: "À l'attention de" }), searchText, displayName);
    await this.selectOption(this.forLabel, displayName);
  }

  /** Fills the first empty product line (a new empty line is appended automatically after each selection). */
  async addLine(productName: string, quantity?: number): Promise<void> {
    const input = this.page.getByRole('combobox', { name: 'Rechercher un produit...' }).last();
    await this.autocomplete(input, productName.slice(0, 6), productName);
    if (quantity && quantity !== 1) {
      // Selecting a product appends a new empty line, so the filled line is the second-to-last one.
      const lines = this.page.getByRole('row').filter({ has: this.page.getByRole('combobox', { name: 'Rechercher un produit...' }) });
      const row = lines.nth((await lines.count()) - 2);
      await row.getByRole('spinbutton').nth(1).fill(String(quantity));
    }
  }

  totalText(): Locator {
    return this.page.getByText(/^\s*Total\s/).last();
  }

  async save(): Promise<void> {
    await expect(this.saveButton).toBeEnabled();
    await this.saveButton.click();
    const confirm = this.page.getByRole('dialog').getByRole('button', { name: 'Continuer' });
    // Invoices ask for confirmation (they become immutable once saved); quotes do not.
    if (this.forLabel === 'Facture pour') await confirm.click();
  }
}

export class QuotesPage extends AppShell {
  readonly form = new SalesDocumentForm(this.page, 'Devis pour');

  async goto(): Promise<void> {
    await this.page.goto(ROUTES.quotes);
    await expect(this.page.getByRole('button', { name: 'Créer un devis' })).toBeVisible();
  }

  async startNew(): Promise<void> {
    await this.page.getByRole('button', { name: 'Créer un devis' }).click();
    await expect(this.page.getByRole('heading', { name: 'Devis', level: 1 })).toBeVisible();
  }

  row(quoteNumber: string): Locator {
    return this.page.getByRole('button', { name: `View quote summary ${quoteNumber}` });
  }

  rowByCustomer(customer: string): Locator {
    return this.page.getByRole('button', { name: /View quote summary/ }).filter({ hasText: customer });
  }
}

export class QuoteSummaryPage extends AppShell {
  /** Opens the summary from the list (deep-linking the drawer is unreliable in Firefox). */
  async goto(quote: { quoteNumber: string }): Promise<void> {
    await this.page.goto(ROUTES.quotes);
    await this.page.getByRole('button', { name: `View quote summary ${quote.quoteNumber}` }).click();
    await expect(this.page.getByRole('heading', { name: `Devis ${quote.quoteNumber}` })).toBeVisible();
  }

  readonly statusGroup = this.page.getByRole('group', { name: 'Statut du devis' });

  async accept(signatory: string): Promise<void> {
    await this.statusGroup.getByRole('button', { name: 'Accepté' }).click();
    await this.page.getByRole('textbox', { name: 'Nom', exact: true }).fill(signatory);
    await this.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  }

  async reject(signatory: string): Promise<void> {
    await this.statusGroup.getByRole('button', { name: 'Rejeté' }).click();
    await this.page.getByRole('textbox', { name: 'Nom', exact: true }).fill(signatory);
    await this.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  }

  async convertToInvoice(): Promise<void> {
    await this.statusGroup.getByRole('button', { name: 'Facturer' }).click();
    await expect(this.page).toHaveURL(/\/factures\/devis\//);
  }

  async openMoreOptions(): Promise<void> {
    await this.page.getByTestId('quote-more-options').click();
  }
}

export class InvoicesPage extends AppShell {
  readonly form = new SalesDocumentForm(this.page, 'Facture pour');

  async goto(): Promise<void> {
    await this.page.goto(ROUTES.invoices);
    await expect(this.page.getByRole('button', { name: 'Créer une facture' })).toBeVisible();
  }

  async startNew(): Promise<void> {
    await this.page.getByRole('button', { name: 'Créer une facture' }).click();
    await expect(this.page.getByRole('heading', { name: 'Facture', level: 1 })).toBeVisible();
  }

  row(invoiceNumber: string): Locator {
    return this.page.getByRole('button', { name: `View invoice summary ${invoiceNumber}` });
  }

  rowByCustomer(customer: string): Locator {
    return this.page.getByRole('button', { name: /View invoice summary/ }).filter({ hasText: customer });
  }
}

export class InvoiceSummaryPage extends AppShell {
  /** Opens the summary from the list (deep-linking the drawer is unreliable in Firefox). */
  async goto(invoice: { invoiceNumber: string }): Promise<void> {
    await this.page.goto(ROUTES.invoices);
    await this.page.getByRole('button', { name: `View invoice summary ${invoice.invoiceNumber}` }).click();
    await expect(this.page.getByRole('heading', { name: `Facture ${invoice.invoiceNumber}` })).toBeVisible();
  }

  readonly heading = this.page.getByRole('heading', { name: /^Facture / });

  async registerPayment(amount?: number, source = 'Caisse par défaut'): Promise<void> {
    await this.page.getByRole('button', { name: 'Enregistrer un paiement' }).click();
    const amountInput = this.page.getByRole('spinbutton', { name: 'Montant' });
    await expect(amountInput).toBeVisible();
    if (amount !== undefined) await amountInput.fill(String(amount));
    await this.selectOption('Source du paiement', source);
    await this.page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  }

  async openMoreOptions(): Promise<void> {
    await this.page.getByTestId('invoice-more-options').click();
  }

  /** Triggers "Télécharger" and returns the PDF API response. */
  async downloadPdf() {
    await this.openMoreOptions();
    const [response] = await Promise.all([
      this.page.waitForResponse((r) => r.url().includes('/Invoice/DownloadInvoicePdf')),
      this.page.getByRole('menuitem', { name: 'Télécharger' }).click(),
    ]);
    return response;
  }
}

export class ExpensesPage extends AppShell {
  async goto(): Promise<void> {
    await this.page.goto(ROUTES.expenses);
    await expect(this.page.getByRole('heading', { name: 'Dépenses', level: 1 })).toBeVisible();
  }

  row(description: string): Locator {
    return this.page.getByRole('button', { name: `Afficher le résumé de la dépense ${description}` });
  }

  async createManual(e: {
    amount: number;
    description: string;
    paymentType?: string;
    source?: string;
    category?: string;
    recordPayment?: boolean;
  }): Promise<void> {
    await this.page.getByRole('button', { name: 'Enregistrer une dépense' }).click();
    await this.page.getByRole('button', { name: 'Formulaire de dépense' }).click();
    await this.page.getByRole('textbox', { name: 'Montant total' }).fill(String(e.amount));
    if (e.recordPayment ?? true) {
      // The payment amount and date are prefilled from the total and operation date.
      await this.page.getByRole('switch', { name: 'Enregistrer un paiement' }).click();
      await this.selectOption('Type de paiement', e.paymentType ?? 'Espèces');
      await this.selectOption('Source du paiement', e.source ?? 'Caisse par défaut');
    }
    await this.selectOption('Catégorie / type', new RegExp(`^${e.category ?? 'Fournitures de bureau'} `));
    await this.page.getByRole('textbox', { name: 'Description générale' }).fill(e.description);
    await this.page.getByRole('button', { name: 'Enregistrer la dépense' }).click();
  }

  async openSummary(description: string): Promise<void> {
    await this.row(description).click();
    await expect(this.page.getByText('Pièces justificatives', { exact: true })).toBeVisible();
  }
}

/** Minimal valid PDF accepted by the expense evidence upload. */
export function evidencePdf(name: string) {
  return { name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') };
}

/**
 * Evidence block shared by the expense summary drawer and the validation panel: both expose a hidden
 * file input (`evidence-input`), an "Ajouter des justificatifs" button and per-file delete buttons.
 */
export class ExpenseEvidence extends AppShell {
  readonly addButton = this.page.getByRole('button', { name: 'Ajouter des justificatifs' });

  async upload(name: string): Promise<void> {
    await this.page.getByTestId('evidence-input').setInputFiles(evidencePdf(name));
    await this.expectToast('Le justificatif a été ajouté');
  }

  file(name: string): Locator {
    return this.page.getByText(name, { exact: true });
  }

  deleteButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Supprimer le justificatif ${name}` });
  }

  async delete(name: string): Promise<void> {
    await this.deleteButton(name).click();
    await this.page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
    await this.expectToast('Le justificatif a été supprimé');
  }
}

export class ExpenseValidationPage extends AppShell {
  async goto(): Promise<void> {
    await this.page.goto(ROUTES.expenseValidation);
    await expect(this.page.getByTestId('view-table')).toBeVisible();
  }

  row(description: string): Locator {
    return this.page.getByRole('button', { name: `Afficher la dépense ${description}` });
  }

  async expand(description: string): Promise<void> {
    await this.row(description).click();
    await expect(this.page.getByTestId('evidence-section')).toBeVisible();
  }

  async validate(): Promise<void> {
    const button = this.page.getByTestId('validate-button');
    await expect(button).toBeEnabled();
    await button.click();
    await this.expectToast('La dépense a été validée');
  }
}

export class DashboardPage extends AppShell {
  async goto(): Promise<void> {
    await this.page.goto(ROUTES.dashboard);
    await expect(this.page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeVisible();
  }

  /** KPI card container, e.g. "Revenu du mois", "Montant encaissé". */
  kpi(label: string): Locator {
    return this.page.locator('div').filter({ has: this.page.getByText(label, { exact: true }) }).filter({ hasText: /XOF|FCFA|\d/ }).last();
  }
}
