// @ts-check
/**
 * Suite registry — the single place that defines which "run types" exist.
 *
 * A suite selects tests by tag (see https://playwright.dev/docs/test-annotations#tag-tests).
 * To add a new run type later:
 *   1. add an entry below (e.g. `smoke: { description: '…', grep: /@smoke/ }`)
 *   2. tag tests with `{ tag: '@smoke' }`
 *   3. run it with `npm run test:suite -- smoke` (or `SUITE=smoke npx playwright test`)
 *
 * @typedef {{ description: string, grep?: RegExp, grepInvert?: RegExp }} SuiteDefinition
 */

/** @type {Record<string, SuiteDefinition>} */
export const suites = {
  full: {
    description: 'Every test in the project (entire application).',
  },
  critical: {
    description: 'Business-critical happy paths only (tagged @critical).',
    grep: /@critical/,
  },
};

export const DEFAULT_SUITE = 'full';

/**
 * @param {string | undefined} name
 * @returns {SuiteDefinition & { name: string }}
 */
export function resolveSuite(name) {
  const key = (name || DEFAULT_SUITE).trim().toLowerCase();
  const suite = suites[key];
  if (!suite) {
    const available = Object.keys(suites).join(', ');
    throw new Error(`Unknown test suite "${name}". Available suites: ${available}`);
  }
  return { name: key, ...suite };
}
