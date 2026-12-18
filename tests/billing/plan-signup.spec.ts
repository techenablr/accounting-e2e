import { test, expect } from '../../src/fixtures/test';
import { newAccount } from '../../src/api/auth';
import { currentSubscription, provisionPaidTenant, subscriptionStatus } from '../../src/api/subscriptions';
import { OnboardingPage, SignUpPage } from '../../src/pages/auth.pages';
import { FakePawaPayPage, PaymentMethodPage, PaymentResultPage, PlanBillingPage } from '../../src/pages/billing.pages';
import { AppShell } from '../../src/pages/app-shell';
import { env } from '../../src/support/env';

// Card payments use the backend Mock provider (no hosted page, no webhook), so the journeys below pay by
// Mobile Money through the fake PawaPay of the stack, where the test chooses "Payer" or "Simuler un échec".
test.describe('Subscriptions — paid plan sign-up', () => {
  test.skip(!env.mockPayments, 'Needs the mock payment providers of the isolated stack (E2E_MOCK_PAYMENTS=true).');

  test('new business signs up on a paid plan, pays by Mobile Money and reaches the dashboard', { tag: '@critical' }, async ({ page, bootstrap }) => {
    test.slow();
    const plan = bootstrap.paidPlans.billing;
    const account = newAccount(plan.id, 'REGULAR_BUSINESS', 'paidsignup');
    const signUp = new SignUpPage(page);

    await signUp.goto(plan.id);
    await signUp.fill(account);
    await signUp.submit();
    await signUp.confirmWithOtp(account.email);

    const paymentMethod = new PaymentMethodPage(page);
    await paymentMethod.expectLoaded(plan.name);
    await paymentMethod.payWithMobileMoney();
    await new FakePawaPayPage(page).pay(plan.price);

    const result = new PaymentResultPage(page);
    await result.expectSucceeded();
    await result.continue();

    const onboarding = new OnboardingPage(page);
    await onboarding.expectLoaded();
    await onboarding.completeBusinessProfile(account.organizationName);

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Tableau de bord', level: 1 })).toBeVisible();
    // The plan's features only: sales, no expenses.
    const shell = new AppShell(page);
    await expect(shell.navLink('Factures')).toBeVisible();
    await expect(shell.navLink('Dépenses')).toBeHidden();
  });

  test('a failed first payment lands on Plan & Billing and can be retried there', async ({ page, bootstrap, api }) => {
    test.slow();
    const plan = bootstrap.paidPlans.billing;
    const account = newAccount(plan.id, 'REGULAR_BUSINESS', 'paidretry');
    const signUp = new SignUpPage(page);

    await signUp.goto(plan.id);
    await signUp.fill(account);
    await signUp.submit();
    await signUp.confirmWithOtp(account.email);

    const paymentMethod = new PaymentMethodPage(page);
    await paymentMethod.expectLoaded(plan.name);
    await paymentMethod.payWithMobileMoney();
    await new FakePawaPayPage(page).fail(plan.price);

    const result = new PaymentResultPage(page);
    await result.expectFailed();
    await result.continue();

    // Onboarding still completes; without an active plan the customer is sent to Plan & Billing.
    const onboarding = new OnboardingPage(page);
    await onboarding.expectLoaded();
    await onboarding.completeBusinessProfile(account.organizationName);

    const planBilling = new PlanBillingPage(page);
    await planBilling.expectLoaded();
    await planBilling.expectCurrentPlan(plan.name, 'En attente');
    await planBilling.expectFailedPayment();
    // A single retry action: picking the payment method happens in the payment modal.
    await expect(planBilling.continueToPaymentButton).toBeHidden();

    const preview = await planBilling.retryFailedPayment();
    await preview.expectPlan(plan.name);
    await preview.expectPaymentChoice();
    await preview.payWithMobileMoney();
    await new FakePawaPayPage(page).pay(plan.price);

    await result.expectSucceeded();
    await result.continue();

    // Back to Plan & Billing (not the dashboard), with the plan active and its features unlocked.
    await planBilling.expectLoaded();
    await planBilling.expectCurrentPlan(plan.name, 'Actif');
    await expect(planBilling.retryPaymentButton).toBeHidden();
    await expect(new AppShell(page).navLink('Factures')).toBeVisible();

    const subscription = await currentSubscription(api);
    expect(subscription.planId).toBe(plan.id);
    expect(subscriptionStatus(subscription)).toBe('active');
  });

  test('after a failed first payment the customer can pay for another plan instead', async ({ page, bootstrap, anonApi, signInAs }) => {
    test.slow();
    const failedPlan = bootstrap.paidPlans.billing;
    const otherPlan = bootstrap.paidPlans.management;
    const account = newAccount(failedPlan.id, 'REGULAR_BUSINESS', 'paidswitch');
    await provisionPaidTenant(anonApi, account, 'FAILED');
    const api = await signInAs(account);

    const planBilling = new PlanBillingPage(page);
    await planBilling.goto();
    await planBilling.expectCurrentPlan(failedPlan.name, 'En attente');
    await planBilling.expectFailedPayment();

    // Choosing another plan restarts the first subscription (it used to fail with
    // "Only Super Admin can reactivate this subscription").
    const preview = await planBilling.choosePlan(otherPlan.name);
    await preview.expectPlan(otherPlan.name);
    await preview.expectPaymentChoice();
    await preview.payWithMobileMoney();
    await new FakePawaPayPage(page).pay(otherPlan.price);

    const result = new PaymentResultPage(page);
    await result.expectSucceeded();
    await result.continue();

    await planBilling.expectLoaded();
    await planBilling.expectCurrentPlan(otherPlan.name, 'Actif');
    await expect(planBilling.retryPaymentButton).toBeHidden();
    // The higher tier's extra feature is available straight away.
    await expect(new AppShell(page).navLink('Dépenses')).toBeVisible();

    const subscription = await currentSubscription(api);
    expect(subscription.planId).toBe(otherPlan.id);
    expect(subscriptionStatus(subscription)).toBe('active');
  });
});
