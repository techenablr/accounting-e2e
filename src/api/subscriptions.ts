import { expect } from '@playwright/test';
import { ApiClient } from './api-client';
import { AuthenticationResponse, PlanSpec, TestAccount, activateAccount, completeProfile, login } from './auth';
import { env } from '../support/env';

/**
 * Paid plans used by the subscription payment tests: monthly XOF plans, so both card and Mobile Money
 * are offered. "Gestion" is the higher tier and adds the expense feature.
 */
export const PAID_PLANS = {
  // 10 000 XOF on purpose: the Mock card provider reports every Stripe invoice as 10 000 XOF due,
  // and retrying a failed first payment re-reads that invoice. The amounts then stay consistent.
  billing: {
    name: 'E2E Facturation',
    description: 'Plan payant E2E (ventes uniquement).',
    price: 10_000,
    features: ['sales'],
  },
  management: {
    name: 'E2E Gestion',
    description: 'Plan payant E2E de niveau supérieur (ventes et dépenses).',
    price: 20_000,
    features: ['sales', 'expense'],
  },
} satisfies Record<string, PlanSpec>;

export interface PlanRef {
  id: number;
  name: string;
  price: number;
}

export interface SubscriptionPaymentResponse {
  paymentId?: number | null;
  depositId?: string | null;
  paymentUrl?: string | null;
  paymentMethod?: string | null;
  status?: string | null;
  message?: string | null;
}

export interface CurrentSubscription {
  subscriptionId: number;
  planId: number;
  planName: string;
  status: string | number;
  billingProvider: string | number | null;
}

export interface PendingSubscriptionPayment {
  paymentId: number;
  status: string;
  purpose: string;
  amount: number;
  subscriptionPlanId?: number | null;
  hasMobileMoneyAttempt?: boolean;
}

export type FakePawaPayOutcome = 'COMPLETED' | 'FAILED';

const SUBSCRIPTION_STATUS = ['created', 'active', 'canceled', 'expired'];

/** Subscription status as a lower-case name, whatever the API serializer emits (number or string). */
export function subscriptionStatus(subscription: CurrentSubscription): string {
  const value = String(subscription.status).toLowerCase();
  return SUBSCRIPTION_STATUS[Number(value)] ?? value;
}

export function currentSubscription(api: ApiClient): Promise<CurrentSubscription> {
  return api.get<CurrentSubscription>('Subscription/GetCurrentSubscription');
}

export function pendingSubscriptionPayment(api: ApiClient): Promise<PendingSubscriptionPayment | null> {
  return api.get<PendingSubscriptionPayment | null>('Subscription/GetPendingMobileMoneyPayment');
}

/** Same as clicking "Payer" / "Simuler un échec" on the fake PawaPay page (callback included). */
export async function settleFakePawaPayDeposit(api: ApiClient, depositId: string, outcome: FakePawaPayOutcome): Promise<void> {
  const { status, body } = await api.raw('POST', `${env.fakePawaPayUrl}/e2e/deposits/${depositId}`, { data: { status: outcome } });
  if (status !== 200) {
    throw new Error(`Fake PawaPay could not settle deposit ${depositId} (${status}): ${JSON.stringify(body)}. Is the stack running? → npm run stack:up`);
  }
}

/**
 * API onboarding on a paid plan paid by Mobile Money:
 * sign-up → OTP → activate → first payment (fake PawaPay decides the outcome) → complete profile → login.
 */
export async function provisionPaidTenant(
  api: ApiClient,
  account: TestAccount,
  outcome: FakePawaPayOutcome = 'COMPLETED',
): Promise<AuthenticationResponse> {
  const activated = await activateAccount(api, account);
  const authed = api.withToken(() => activated.jwToken);

  const payment = await authed.post<SubscriptionPaymentResponse>('Subscription/PayForNewSubscription', {
    subscriptionPlanId: account.planId,
    cardHolderName: `${account.firstName} ${account.lastName}`,
    email: account.email,
    billingCycle: 'Monthly',
    tenantId: activated.user.tenantId,
    paymentMethod: 'MobileMoney',
  });
  if (!payment.depositId) throw new Error(`No Mobile Money deposit was created: ${JSON.stringify(payment)}`);

  await settleFakePawaPayDeposit(api, payment.depositId, outcome);
  const expected = outcome === 'COMPLETED' ? 'succeeded' : 'failed';
  await expect
    .poll(
      async () => String((await authed.get<{ status: string }>(`Subscription/MobileMoneyPaymentStatus/${payment.depositId}`)).status).toLowerCase(),
      { message: `first payment should be ${expected}`, timeout: 15_000 },
    )
    .toBe(expected);

  await completeProfile(authed, account);

  // Fresh login so the JWT carries the subscription feature claims.
  return login(api, account.email, account.password);
}
