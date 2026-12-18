import { ApiClient } from './api-client';
import { env } from '../support/env';
import { readLatestOtp } from '../support/otp';
import { companyName, faker, uniqueEmail } from '../data/unique';

export interface AuthTokens {
  jwToken: string;
  refreshToken: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  tenantId: string;
  role: string;
  tenantType: string;
  organizationName: string;
  features: string[];
}

export interface AuthenticationResponse extends AuthTokens {
  user: AuthUser;
  isVerified: boolean;
}

export type TenantType = 'REGULAR_BUSINESS' | 'ACCOUNTING_ORGANIZATION';

export interface PlanItem {
  id: number;
  name: string;
  price: number;
  tenantType: TenantType;
  features: string[];
  isDisabled: boolean;
}

export interface TestAccount {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organizationName: string;
  tenantType: TenantType;
  planId: number;
}

export const ALL_FEATURES = ['sales', 'expense', 'accounting', 'reconciliation', 'ai_assistant', 'invoice_reminder_automation'];

export interface PlanSpec {
  name: string;
  description: string;
  price: number;
  features: string[];
  tenantType?: TenantType;
}

export async function login(api: ApiClient, email: string, password: string): Promise<AuthenticationResponse> {
  return api.post<AuthenticationResponse>('Auth/Login', { userName: email, password });
}

/** Creates the platform (super) admin on a fresh database, or logs in if it already exists. */
export async function ensurePlatformAdmin(api: ApiClient): Promise<AuthenticationResponse> {
  const status = await api.get<{ isAvailable: boolean }>('PlatformSetup/Status');
  if (status.isAvailable) {
    return api.post<AuthenticationResponse>('PlatformSetup/Create', {
      organizationName: 'Kompta E2E Platform',
      firstName: 'Platform',
      lastName: 'Admin',
      email: env.platformAdmin.email,
      password: env.platformAdmin.password,
    });
  }
  return login(api, env.platformAdmin.email, env.platformAdmin.password);
}

/** Ensures a free, all-features subscription plan exists for the given tenant type and returns its id. */
export async function ensureFreePlan(adminApi: ApiClient, tenantType: TenantType = 'REGULAR_BUSINESS'): Promise<PlanItem> {
  return ensurePlan(adminApi, {
    name: `${env.planName}${tenantType === 'REGULAR_BUSINESS' ? '' : ' Cabinet'}`,
    description: 'Plan gratuit utilisé par les tests E2E (toutes fonctionnalités).',
    price: 0,
    features: ALL_FEATURES,
    tenantType,
  });
}

/** Idempotently creates a monthly XOF plan through the platform-admin API (reused when it already exists). */
export async function ensurePlan(adminApi: ApiClient, spec: PlanSpec): Promise<PlanItem> {
  const tenantType = spec.tenantType ?? 'REGULAR_BUSINESS';
  const plans = await adminApi.get<PlanItem[]>('platformadmin/plans', { includeDisabled: true });
  const existing = plans.find((p) => p.name === spec.name && p.tenantType === tenantType && !p.isDisabled);
  if (existing) return existing;

  return adminApi.post<PlanItem>('platformadmin/plans', {
    name: spec.name,
    description: spec.description,
    planDetails: null,
    trialPeriodDays: null,
    price: spec.price,
    currency: 'XOF',
    billingCycle: 'Monthly',
    tenantType,
    features: spec.features,
    isDisabled: false,
    availableToTenantId: null,
  });
}

export function newAccount(planId: number, tenantType: TenantType = 'REGULAR_BUSINESS', emailPrefix = 'owner'): TestAccount {
  return {
    email: uniqueEmail(emailPrefix),
    password: env.userPassword,
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
    organizationName: companyName(),
    tenantType,
    planId,
  };
}

/** Step 1 of sign-up: creates the user + tenant (an OTP is generated and stored in the Identity DB). */
export async function signUp(api: ApiClient, account: TestAccount): Promise<string> {
  return api.put<string>('Account/SignUp', {
    email: account.email,
    password: account.password,
    firstName: account.firstName,
    lastName: account.lastName,
    phoneNumber: '0700000000',
    organizationName: account.organizationName,
    tenantType: account.tenantType,
  });
}

export const DEFAULT_BUSINESS_PROFILE = {
  jobTitle: 'Propriétaire',
  sector: 'consulting',
  legalForm: 'sarl',
  lengthOfExistence: '1-3',
  countryCode: 'CI',
  accountantSituation: 'Non, je fais tout moi-même.',
};

/** Sign-up → OTP (read from DB) → activation. Returns the session of the new owner, before any subscription. */
export async function activateAccount(api: ApiClient, account: TestAccount): Promise<AuthenticationResponse> {
  await signUp(api, account);
  const otp = await readLatestOtp(account.email);
  return api.post<AuthenticationResponse>('Auth/ActivateTenantWithOtp', { email: account.email, otp });
}

/** The onboarding ("more-info") step, through the API. */
export async function completeProfile(authed: ApiClient, account: TestAccount): Promise<void> {
  await authed.patch('Account/CompleteAccountProfile', {
    ...DEFAULT_BUSINESS_PROFILE,
    legalName: account.organizationName,
    ...(account.tenantType === 'ACCOUNTING_ORGANIZATION'
      ? { jobTitle: 'Comptable', accountingOrganizationType: 'cabinet', accountantCountRange: '1-5', managedCompaniesRange: '1-10' }
      : {}),
  });
}

/**
 * Full API onboarding identical to the UI journey:
 * sign-up → OTP (read from DB) → activate → subscribe to the free plan → complete profile → login.
 */
export async function provisionTenant(api: ApiClient, account: TestAccount): Promise<AuthenticationResponse> {
  const activated = await activateAccount(api, account);

  const authed = api.withToken(() => activated.jwToken);
  await authed.post('Subscription/PayForNewSubscription', {
    subscriptionPlanId: account.planId,
    cardHolderName: `${account.firstName} ${account.lastName}`,
    email: account.email,
    billingCycle: 'Monthly',
    tenantId: activated.user.tenantId,
    paymentMethod: 'Card',
  });

  await completeProfile(authed, account);

  // Fresh login so the JWT carries the subscription feature claims.
  return login(api, account.email, account.password);
}
