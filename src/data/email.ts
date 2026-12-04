export const TEST_EMAIL_DOMAIN = 'zoriirkoo.resend.app';

/** Builds an address on the dedicated domain used by all E2E test data. */
export function testEmail(localPart: string): string {
  const normalized = localPart.trim().toLowerCase().replace(/[^a-z0-9._+-]/g, '');
  if (!normalized) {
    throw new Error('A test email local part is required.');
  }

  return `${normalized}@${TEST_EMAIL_DOMAIN}`;
}
