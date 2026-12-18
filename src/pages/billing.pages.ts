import { expect, Locator, Page } from '@playwright/test';
import { env } from '../support/env';

export const PLAN_BILLING_URL = '/parametres?panel=plan-billing';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sign-up step 3: `/payment-method?spid=…` — choose how to pay the selected paid plan. */
export class PaymentMethodPage {
  constructor(readonly page: Page) {}

  async expectLoaded(planName: string): Promise<void> {
    await expect(this.page).toHaveURL(/\/payment-method/, { timeout: 20_000 });
    await expect(this.page.getByRole('heading', { name: 'Choisissez votre mode de paiement' })).toBeVisible();
    await expect(this.page.getByText(planName, { exact: true })).toBeVisible();
  }

  async payWithMobileMoney(): Promise<void> {
    await this.page.getByRole('button', { name: 'Mobile Money' }).click();
  }
}

/** The fake PawaPay payment page (docker/fake-pawapay): the test decides the outcome. */
export class FakePawaPayPage {
  constructor(readonly page: Page) {}

  async expectLoaded(amount: number): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`^${escapeRegExp(env.fakePawaPayUrl)}/pay/`), { timeout: 20_000 });
    await expect(this.page.getByTestId('fake-pawapay-amount')).toHaveText(`${amount} XOF`);
  }

  async pay(amount: number): Promise<void> {
    await this.expectLoaded(amount);
    await this.page.getByRole('button', { name: 'Payer' }).click();
  }

  async fail(amount: number): Promise<void> {
    await this.expectLoaded(amount);
    await this.page.getByRole('button', { name: 'Simuler un échec' }).click();
  }
}

/** `/thankyouforpayment` — where PawaPay (and Stripe) send the customer back. */
export class PaymentResultPage {
  constructor(readonly page: Page) {}

  async expectSucceeded(): Promise<void> {
    await expect(this.page).toHaveURL(/\/thankyouforpayment/);
    await expect(this.page.getByRole('heading', { name: 'Paiement confirmé' })).toBeVisible({ timeout: 30_000 });
  }

  async expectFailed(): Promise<void> {
    await expect(this.page).toHaveURL(/\/thankyouforpayment/);
    await expect(this.page.getByRole('heading', { name: 'Paiement non abouti' })).toBeVisible({ timeout: 30_000 });
  }

  async continue(): Promise<void> {
    await this.page.getByRole('button', { name: 'Continuer' }).click();
  }
}

/** Settings → "Abonnement et facturation" panel. */
export class PlanBillingPage {
  constructor(readonly page: Page) {}

  get currentSubscription(): Locator {
    return this.page.getByTestId('current-subscription');
  }

  planCard(planName: string): Locator {
    return this.page.getByTestId('plan-card').filter({ hasText: planName });
  }

  get retryPaymentButton(): Locator {
    return this.page.getByRole('button', { name: 'Réessayer le paiement' });
  }

  get continueToPaymentButton(): Locator {
    return this.page.getByRole('button', { name: 'Continuer vers le paiement' });
  }

  async goto(): Promise<void> {
    await this.page.goto(PLAN_BILLING_URL);
    await this.expectLoaded();
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/\/parametres\?panel=plan-billing/, { timeout: 30_000 });
    await expect(this.currentSubscription).toBeVisible({ timeout: 20_000 });
  }

  /** "Abonnement actuel" shows the plan and its status badge (e.g. "Actif", "En attente"). */
  async expectCurrentPlan(planName: string, status: 'Actif' | 'En attente'): Promise<void> {
    await expect(this.currentSubscription.getByText(planName, { exact: true })).toBeVisible();
    await expect(this.currentSubscription.getByText(status, { exact: true })).toBeVisible();
  }

  async expectFailedPayment(): Promise<void> {
    await expect(this.page.getByText(/Paiement (Mobile Money|par carte) non abouti/)).toBeVisible();
    await expect(this.retryPaymentButton).toBeVisible();
  }

  /** Clicking a plan card other than the current one opens the payment preview. */
  async choosePlan(planName: string): Promise<PaymentPreviewDialog> {
    await this.planCard(planName).click();
    return PaymentPreviewDialog.open(this.page);
  }

  async retryFailedPayment(): Promise<PaymentPreviewDialog> {
    await this.retryPaymentButton.click();
    return PaymentPreviewDialog.open(this.page);
  }
}

/** Payment preview modal opened from Plan & Billing (amount due, plan dates, payment methods). */
export class PaymentPreviewDialog {
  private constructor(readonly dialog: Locator) {}

  static async open(page: Page): Promise<PaymentPreviewDialog> {
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Calcul du paiement…')).toBeHidden({ timeout: 20_000 });
    return new PaymentPreviewDialog(dialog);
  }

  async expectPlan(planName: string): Promise<void> {
    await expect(this.dialog.getByText(planName, { exact: true })).toBeVisible();
  }

  async expectMessage(message: string | RegExp): Promise<void> {
    await expect(this.dialog.getByText(message)).toBeVisible();
  }

  /** The preview was computed: both payment methods are offered (no "Payment not found"-style error). */
  async expectPaymentChoice(): Promise<void> {
    await expect(this.dialog.getByRole('heading', { name: 'Choisissez votre mode de paiement' })).toBeVisible();
    await expect(this.dialog.getByRole('button', { name: 'Carte bancaire' })).toBeVisible();
    await expect(this.dialog.getByRole('button', { name: 'Mobile Money' })).toBeVisible();
  }

  async payWithMobileMoney(): Promise<void> {
    await this.dialog.getByRole('button', { name: 'Mobile Money' }).click();
  }

  async confirmChange(): Promise<void> {
    await this.dialog.getByRole('button', { name: 'Confirmer le changement' }).click();
    await expect(this.dialog).toBeHidden({ timeout: 20_000 });
  }

  async cancel(): Promise<void> {
    await this.dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(this.dialog).toBeHidden();
  }
}
