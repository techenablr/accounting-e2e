import { test, expect } from '../../src/fixtures/test';
import { newAccount } from '../../src/api/auth';
import { currentSubscription, provisionPaidTenant, subscriptionStatus } from '../../src/api/subscriptions';
import { PlanBillingPage } from '../../src/pages/billing.pages';
import { AppShell } from '../../src/pages/app-shell';
import { env } from '../../src/support/env';

test.describe('Subscriptions — plan change after sign-up', () => {
  test.skip(!env.mockPayments, 'Needs the mock payment providers of the isolated stack (E2E_MOCK_PAYMENTS=true).');

  test('upgrading to a higher tier unlocks its features without reloading, and the new plan sticks', async ({ page, bootstrap, anonApi, signInAs }) => {
    test.slow();
    const lowerPlan = bootstrap.paidPlans.billing;
    const higherPlan = bootstrap.paidPlans.management;
    const account = newAccount(lowerPlan.id, 'REGULAR_BUSINESS', 'upgrade');
    await provisionPaidTenant(anonApi, account, 'COMPLETED');
    const api = await signInAs(account);

    const planBilling = new PlanBillingPage(page);
    const shell = new AppShell(page);
    await planBilling.goto();
    await planBilling.expectCurrentPlan(lowerPlan.name, 'Actif');
    await expect(shell.navLink('Dépenses')).toBeHidden();
    await page.evaluate(() => Object.assign(window, { __e2eSamePage: true }));

    // The Mock card provider quotes no proration, so the change is applied on confirmation,
    // without a payment page: the app must refresh the token itself.
    const preview = await planBilling.choosePlan(higherPlan.name);
    await preview.expectPlan(higherPlan.name);
    await preview.confirmChange();

    await shell.expectToast('Votre forfait a été modifié');
    await planBilling.expectCurrentPlan(higherPlan.name, 'Actif');
    await expect(shell.navLink('Dépenses')).toBeVisible();
    await shell.navLink('Dépenses').click();
    await expect(page.getByRole('heading', { name: 'Dépenses', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __e2eSamePage?: boolean }).__e2eSamePage)).toBe(true);

    // The change is persisted: after a reload the higher tier is still current, selecting it again is a
    // no-op, and only the lower tier is offered as a downgrade.
    await planBilling.goto();
    await planBilling.expectCurrentPlan(higherPlan.name, 'Actif');
    await planBilling.planCard(higherPlan.name).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    const downgrade = await planBilling.choosePlan(lowerPlan.name);
    await downgrade.expectMessage("Votre forfait actuel reste actif jusqu'à sa date de fin. Le nouveau forfait prendra effet ensuite.");
    await downgrade.cancel();

    const subscription = await currentSubscription(api);
    expect(subscription.planId).toBe(higherPlan.id);
    expect(subscriptionStatus(subscription)).toBe('active');
  });
});
