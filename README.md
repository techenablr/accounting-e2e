# accounting-e2e — Kompta end-to-end tests

Playwright + TypeScript end-to-end suite for **Kompta**: the Angular frontend
(`accounting-frontend`) running against the real .NET API (`accounting-middleware`) and PostgreSQL.

## TL;DR

```powershell
npm install
npx playwright install chromium firefox
copy .env.example .env          # defaults target the isolated stack below
npm run stack:up                # build + start the isolated E2E stack (fresh DB every time)
npm run test:critical           # business-critical paths only
npm run test:full               # entire application
npm run report                  # open the HTML report
npm run stack:down
```

## Test suites (run types)

Suites are defined in one place: [`suites.config.mjs`](./suites.config.mjs). A suite selects tests by
[tag](https://playwright.dev/docs/test-annotations#tag-tests).

| Suite      | Command                 | Selects                                       |
|------------|-------------------------|-----------------------------------------------|
| `full`     | `npm run test:full`     | every test (default)                          |
| `critical` | `npm run test:critical` | tests tagged `@critical`                      |
| any        | `npm run test:suite -- <name> [playwright args]` | the named suite      |

`npm run suites` lists the registered suites. `SUITE=<name> npx playwright test` works too.

### Adding a new run type

1. Add an entry to `suites.config.mjs`, e.g. `smoke: { description: 'Smoke checks', grep: /@smoke/ }`.
2. Tag the tests: `test('…', { tag: ['@smoke'] }, async (...) => { … })` (a test can have several tags).
3. Run it: `npm run test:suite -- smoke`.

Suites can also exclude tags (`grepInvert`) — e.g. a `nightly` suite that skips `@slow`.

### Current `@critical` coverage

Sign-in, protected-route redirect, sign-up (OTP + onboarding), paid-plan sign-up paid by Mobile Money,
create customer, create product, create quote (multi-line totals), create invoice, quote → invoice
conversion, invoice PDF download, full payment → "Payé", dashboard revenue KPIs, manual expense.

## Browsers

Two projects: `chromium` and `firefox` (`npm run test:chromium` / `npm run test:firefox`, or
`--project=<name>`). Firefox has longer timeouts and one local retry because it boots the Angular
app noticeably slower and headless Firefox on Windows occasionally hangs (`RenderCompositorSWGL`
errors) — a retried test is reported as *flaky* in the report.

## The isolated E2E stack

`docker/compose.e2e.yml` (project name `accounting-e2e`) builds the API and SPA **from the sibling
repositories** and never touches the `accounting-infra` stack:

| Service    | Host port | Notes                                                                 |
|------------|-----------|-----------------------------------------------------------------------|
| frontend   | 4300      | nginx serving the SPA and proxying `/api` to the backend              |
| backend    | 5350      | direct API access (debug)                                             |
| postgres   | 55432     | `pgvector/pgvector:pg16` on tmpfs → **fresh database on every `up`**  |
| azurite    | —         | Azure Blob Storage emulator                                           |
| pawapay    | 4310      | fake PawaPay API + payment page (`docker/fake-pawapay/server.mjs`)    |

All external integrations are mocked/disabled: card payments (`Mock` provider), Mobile Money (fake
PawaPay), e-mail (no Resend key — the OTP is still persisted), FNE, GenAI workers. Every credential in
the compose file is a throw-away test value.

Repository locations default to `../../accounting-frontend` and `../../../source/repos/accounting-middleware`
(relative to `docker/`); override with `FRONTEND_REPO` / `MIDDLEWARE_REPO` env vars.
Rebuild after changing app code: `npm run stack:up` (it passes `--build`).

> If Docker fails pulling base images with *"A specified logon session does not exist"* (Windows
> credential helper), run with an anonymous config:
> `$env:DOCKER_CONFIG="$env:TEMP\docker-anon"; '{}' > $env:DOCKER_CONFIG\config.json`.

To target another environment, change `BASE_URL`, `API_URL` and `E2E_IDENTITY_DB_URL` in `.env`.

## How test data works

* **Global setup** (`tests/setup/global.setup.ts`) — on a fresh DB it creates the platform (super)
  admin through `/PlatformSetup/Create`, a free, all-features plan (`E2E Tout inclus`) and two paid
  monthly XOF plans (`E2E Facturation` 10 000 XOF — sales; `E2E Gestion` 20 000 XOF — sales + expenses)
  through the platform-admin API. Idempotent: reuses them if they exist.
* **One tenant per worker** — each Playwright worker signs up its own tenant through the real API
  flow (sign-up → OTP → activation → free subscription → profile completion). The OTP is read from
  the Identity database (`identity.user_otps`), since no e-mail is sent in E2E.
* **One live session per user** — the backend rotates the security stamp on every login / app load,
  invalidating older tokens. Therefore:
  * each test logs in through the API and injects the tokens into `localStorage` before the app
    boots (`appPage` fixture) — no shared `storageState`;
  * the `api` fixture always uses the token the browser currently holds;
  * tests that need a clean account call `createTenant()` + `signInAs()`;
  * platform-admin tests run serially and only in Chromium.
* Business data is created per test through the API (`src/api/sales.ts`) with unique names, so tests
  never depend on each other.

## Subscription payments

`tests/billing/` covers paid-plan sign-up and plan changes against the stack's mock providers:

* **Mobile Money** goes through the real backend flow and the fake PawaPay. The browser is
  redirected to its payment page (`http://localhost:4310/pay/<depositId>`), where the test clicks
  **Payer** or **Simuler un échec**. The fake then sends the deposit callback to the backend and
  redirects back to the app, like PawaPay does. API-only setup uses
  `POST /e2e/deposits/<depositId>` (`settleFakePawaPayDeposit`, `provisionPaidTenant` in
  `src/api/subscriptions.ts`).
* **Card** uses the backend `Mock` provider: it has no hosted page and sends no webhook, so card
  payments are never confirmed. Its plan-change quote is always 0, so an upgrade between paid plans
  is applied on "Confirmer le changement", without a payment page. Every Stripe invoice it reports is
  10 000 XOF due, which is why `E2E Facturation` costs 10 000 XOF.
* Covered: paid sign-up → dashboard; a failed first payment → onboarding → Plan & Billing → single
  "Réessayer le paiement" → paid, back on Plan & Billing; a failed first payment → another plan
  (restart); an upgrade unlocking the new features without a reload, persisting, with the lower tier
  offered as a downgrade.
* Not covered (needs real Stripe): Checkout pages and webhooks, Stripe-specific invoice states (e.g.
  a first invoice still in draft), renewals.
* The suite skips these tests when `E2E_MOCK_PAYMENTS=false` (e.g. when targeting an environment with
  real providers).

## Layout

```
docker/compose.e2e.yml   isolated stack
docker/fake-pawapay/     fake PawaPay API + payment page (Mobile Money)
suites.config.mjs        suite registry (run types)
scripts/run-suite.mjs    `npm run test:suite -- <name>`
src/api/                 typed API client, provisioning (auth.ts, subscriptions.ts) and data seeders (sales.ts)
src/fixtures/test.ts     custom `test` with workerAccount / appPage / api / createTenant / signInAs
src/pages/               page objects (auth, billing, sales, expenses, dashboard…)
src/support/             env, OTP reader, bootstrap
tests/                   specs grouped by area (auth, billing, sales, expenses, accounting, settings, …)
```

## Writing tests

```ts
import { test, expect } from '../../src/fixtures/test';
import { createContact } from '../../src/api/sales';

test('my scenario', { tag: '@critical' }, async ({ appPage, api }) => {
  const customer = await createContact(api);   // arrange through the API
  await appPage.goto('/operations/gestiondesventes/clients');
  await expect(appPage.getByRole('link', { name: new RegExp(customer.lastName) })).toBeVisible();
});
```

* Prefer role/label locators (the UI is in French). Use `data-testid` only for elements without an
  accessible name — e.g. `invoice-more-options` / `quote-more-options` in the frontend.
* Use `npm run codegen` to explore selectors against the running stack.

## Known limitations

* GenAI is not configured in the stack: the assistant is covered at UI level only.
* Deep-linking straight to a quote/invoice *summary* URL does not open the drawer in Firefox, so the
  page objects open summaries from the list (as a user would).
* CI integration is not set up yet; the configuration is environment-driven (`CI=1` enables
  retries and `forbidOnly`).
