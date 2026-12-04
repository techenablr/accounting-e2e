import { test as setup, expect } from '@playwright/test';
import { runBootstrap } from '../../src/support/bootstrap';

setup('bootstrap platform admin and free test plan', async () => {
  const state = await runBootstrap();
  expect(state.planId).toBeGreaterThan(0);
});
