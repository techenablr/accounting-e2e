import fs from 'node:fs';
import path from 'node:path';
import { ApiClient } from '../api/api-client';
import { ensureFreePlan, ensurePlan, ensurePlatformAdmin } from '../api/auth';
import { PAID_PLANS, PlanRef } from '../api/subscriptions';

export interface BootstrapState {
  planId: number;
  /** Paid monthly XOF plans for the subscription payment tests (see PAID_PLANS). */
  paidPlans: Record<keyof typeof PAID_PLANS, PlanRef>;
  createdAt: string;
}

export const AUTH_DIR = path.resolve(process.cwd(), '.auth');
const BOOTSTRAP_FILE = path.join(AUTH_DIR, 'bootstrap.json');

/** Waits until the API answers (anonymous plan listing) — used before any provisioning. */
export async function waitForApi(api: ApiClient, timeoutMs = 120_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const { status } = await api.raw('GET', 'Subscription/GetPlans');
      if (status < 500) return;
      lastError = `HTTP ${status}`;
    } catch (error) {
      lastError = (error as Error).message;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`API not reachable within ${timeoutMs}ms (${lastError}). Is the stack running? → npm run stack:up`);
}

/** Idempotent environment bootstrap: platform admin, free all-features plan and the paid test plans. */
export async function runBootstrap(): Promise<BootstrapState> {
  const api = await ApiClient.create();
  try {
    await waitForApi(api);
    const admin = await ensurePlatformAdmin(api);
    const adminApi = api.withToken(() => admin.jwToken);
    const plan = await ensureFreePlan(adminApi);
    const billing = await ensurePlan(adminApi, PAID_PLANS.billing);
    const management = await ensurePlan(adminApi, PAID_PLANS.management);
    const state: BootstrapState = {
      planId: plan.id,
      paidPlans: {
        billing: { id: billing.id, name: billing.name, price: billing.price },
        management: { id: management.id, name: management.name, price: management.price },
      },
      createdAt: new Date().toISOString(),
    };
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(BOOTSTRAP_FILE, JSON.stringify(state, null, 2));
    return state;
  } finally {
    await api.dispose();
  }
}

export async function readBootstrap(): Promise<BootstrapState> {
  if (fs.existsSync(BOOTSTRAP_FILE)) {
    const state = JSON.parse(fs.readFileSync(BOOTSTRAP_FILE, 'utf8')) as Partial<BootstrapState>;
    // Files written before the paid plans existed are refreshed.
    if (state.paidPlans) return state as BootstrapState;
  }
  return runBootstrap();
}
