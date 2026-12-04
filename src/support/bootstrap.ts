import fs from 'node:fs';
import path from 'node:path';
import { ApiClient } from '../api/api-client';
import { ensureFreePlan, ensurePlatformAdmin } from '../api/auth';

export interface BootstrapState {
  planId: number;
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

/** Idempotent environment bootstrap: platform admin + free all-features plan. */
export async function runBootstrap(): Promise<BootstrapState> {
  const api = await ApiClient.create();
  try {
    await waitForApi(api);
    const admin = await ensurePlatformAdmin(api);
    const plan = await ensureFreePlan(api.withToken(() => admin.jwToken));
    const state: BootstrapState = { planId: plan.id, createdAt: new Date().toISOString() };
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(BOOTSTRAP_FILE, JSON.stringify(state, null, 2));
    return state;
  } finally {
    await api.dispose();
  }
}

export async function readBootstrap(): Promise<BootstrapState> {
  if (fs.existsSync(BOOTSTRAP_FILE)) {
    return JSON.parse(fs.readFileSync(BOOTSTRAP_FILE, 'utf8')) as BootstrapState;
  }
  return runBootstrap();
}
