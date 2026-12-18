import 'dotenv/config';
import { testEmail } from '../data/email';

function read(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() !== '' ? value.trim() : fallback;
}

const baseUrl = read('BASE_URL', 'http://localhost:4300').replace(/\/$/, '');

export const env = {
  baseUrl,
  apiUrl: read('API_URL', `${baseUrl}/api/v1`).replace(/\/$/, ''),
  identityDbUrl: read('E2E_IDENTITY_DB_URL', 'postgres://e2e:e2e_password@localhost:55432/identity'),
  platformAdmin: {
    email: read('E2E_PLATFORM_ADMIN_EMAIL', testEmail('platform.admin')),
    password: read('E2E_PLATFORM_ADMIN_PASSWORD', 'E2e!Admin2026'),
  },
  userPassword: read('E2E_USER_PASSWORD', 'E2e!Passw0rd'),
  planName: read('E2E_PLAN_NAME', 'E2E Tout inclus'),
  /** Fake PawaPay of the isolated stack (docker/fake-pawapay), reachable from the host. */
  fakePawaPayUrl: read('E2E_FAKE_PAWAPAY_URL', 'http://localhost:4310').replace(/\/$/, ''),
  /**
   * Subscription payment tests need the stack's mock providers (Mock card provider + fake PawaPay).
   * Set to `false` when targeting an environment with real providers.
   */
  mockPayments: read('E2E_MOCK_PAYMENTS', 'true').toLowerCase() !== 'false',
};
