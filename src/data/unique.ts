import { faker } from '@faker-js/faker/locale/fr';
import { testEmail } from './email';

/** Short unique token used to keep test data distinguishable across parallel workers and runs. */
export function uid(length = 6): string {
  return faker.string.alphanumeric({ length, casing: 'lower' });
}

export function uniqueEmail(prefix = 'user'): string {
  return testEmail(`${prefix}.${Date.now().toString(36)}.${uid(4)}`);
}

export function companyName(): string {
  return `E2E ${faker.company.name().slice(0, 30)} ${uid(4)}`;
}

export { faker };
