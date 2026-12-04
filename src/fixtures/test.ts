import { test as base, expect, Page } from '@playwright/test';
import { ApiClient } from '../api/api-client';
import { AuthenticationResponse, AuthUser, TestAccount, login, newAccount, provisionTenant } from '../api/auth';
import { BootstrapState, readBootstrap } from '../support/bootstrap';
import { env } from '../support/env';

export interface ProvisionedAccount {
  account: TestAccount;
  user: AuthUser;
}

export interface Session {
  account: TestAccount;
  user: AuthUser;
  tokens: { jwToken: string; refreshToken: string };
}

interface WorkerFixtures {
  bootstrap: BootstrapState;
  /** A tenant owner dedicated to this worker (one user = one live session, see README). */
  workerAccount: ProvisionedAccount;
}

interface TestFixtures {
  /** Fresh API login for the worker account. */
  session: Session;
  /** Page already signed in as the worker account (tokens injected before the app boots). */
  appPage: Page;
  /** Authenticated API client following the token currently used by `appPage` (the app rotates it). */
  api: ApiClient;
  /** Anonymous API client. */
  anonApi: ApiClient;
  /** Creates an additional, isolated tenant (fresh data) for tests that need an empty account. */
  createTenant: () => Promise<ProvisionedAccount>;
  /** Signs `page` in as the given account (API login + token injection). Returns an API client for that user. */
  signInAs: (account: TestAccount) => Promise<ApiClient>;
}

export async function injectSession(page: Page, tokens: { jwToken: string; refreshToken: string }): Promise<void> {
  await page.addInitScript(
    ([accessToken, refreshToken]) => {
      // Only once per tab, so app-side sign-out / token rotation is not overwritten on reload.
      if (!window.sessionStorage.getItem('__e2e_session_injected')) {
        window.localStorage.setItem('accessToken', accessToken);
        window.localStorage.setItem('refreshToken', refreshToken);
        window.sessionStorage.setItem('__e2e_session_injected', '1');
      }
    },
    [tokens.jwToken, tokens.refreshToken] as const,
  );
}

async function currentPageToken(page: Page): Promise<string | undefined> {
  try {
    if (!page.isClosed() && page.url().startsWith(env.baseUrl)) {
      return (await page.evaluate(() => window.localStorage.getItem('accessToken'))) ?? undefined;
    }
  } catch {
    // page navigating / closed — fall back to the session token
  }
  return undefined;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  bootstrap: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(await readBootstrap());
    },
    { scope: 'worker' },
  ],

  workerAccount: [
    async ({ bootstrap }, use) => {
      const api = await ApiClient.create();
      const account = newAccount(bootstrap.planId, 'REGULAR_BUSINESS', 'worker');
      const auth = await provisionTenant(api, account);
      await api.dispose();
      await use({ account, user: auth.user });
    },
    { scope: 'worker', timeout: 60_000 },
  ],

  // eslint-disable-next-line no-empty-pattern
  anonApi: async ({}, use) => {
    const api = await ApiClient.create();
    await use(api);
    await api.dispose();
  },

  session: async ({ workerAccount, anonApi }, use) => {
    const auth: AuthenticationResponse = await login(anonApi, workerAccount.account.email, workerAccount.account.password);
    await use({
      account: workerAccount.account,
      user: auth.user,
      tokens: { jwToken: auth.jwToken, refreshToken: auth.refreshToken },
    });
  },

  appPage: async ({ page, session }, use) => {
    await injectSession(page, session.tokens);
    await use(page);
  },

  api: async ({ page, session }, use) => {
    const api = await ApiClient.create(async () => (await currentPageToken(page)) ?? session.tokens.jwToken);
    await use(api);
    await api.dispose();
  },

  createTenant: async ({ bootstrap, anonApi }, use) => {
    await use(async () => {
      const account = newAccount(bootstrap.planId, 'REGULAR_BUSINESS', 'tenant');
      const auth = await provisionTenant(anonApi, account);
      return { account, user: auth.user };
    });
  },

  signInAs: async ({ page, anonApi }, use) => {
    const clients: ApiClient[] = [];
    await use(async (account) => {
      const auth = await login(anonApi, account.email, account.password);
      await injectSession(page, { jwToken: auth.jwToken, refreshToken: auth.refreshToken });
      const client = await ApiClient.create(async () => (await currentPageToken(page)) ?? auth.jwToken);
      clients.push(client);
      return client;
    });
    await Promise.all(clients.map((c) => c.dispose()));
  },
});

export { expect };
