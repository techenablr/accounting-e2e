import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';
import { resolveSuite } from './suites.config.mjs';

const suite = resolveSuite(process.env.SUITE);
const baseURL = (process.env.BASE_URL || 'http://localhost:4300').replace(/\/$/, '');
const isCI = !!process.env.CI;

const browserDefaults = {
  baseURL,
  locale: 'fr-FR',
  timezoneId: 'Africa/Abidjan',
  viewport: { width: 1440, height: 900 },
};

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: process.env.WORKERS ? Number(process.env.WORKERS) : isCI ? 2 : 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  grep: suite.grep,
  grepInvert: suite.grepInvert,
  metadata: { suite: suite.name },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
      grep: /.*/,
      grepInvert: undefined,
    },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], ...browserDefaults },
    },
    {
      name: 'firefox',
      dependencies: ['setup'],
      // Firefox boots the Angular app noticeably slower (software rendering on CI/Windows hosts).
      // Headless Firefox on Windows also occasionally hangs (RenderCompositorSWGL errors): allow one retry.
      timeout: 90_000,
      retries: isCI ? 2 : 1,
      expect: { timeout: 25_000 },
      use: { ...devices['Desktop Firefox'], ...browserDefaults, actionTimeout: 25_000 },
    },
  ],
});
