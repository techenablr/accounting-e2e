import { expect, Locator, Page } from '@playwright/test';

/** Shared helpers for the Fuse/Angular Material shell. */
export class AppShell {
  constructor(readonly page: Page) {}

  /** Material snackbar / toast message. */
  toast(text: string | RegExp): Locator {
    return this.page.locator('mat-snack-bar-container, .mat-mdc-snack-bar-container, simple-snack-bar').filter({ hasText: text });
  }

  async expectToast(text: string | RegExp): Promise<void> {
    await expect(this.toast(text).first()).toBeVisible();
  }

  navLink(name: string): Locator {
    return this.page.getByRole('link', { name, exact: true });
  }

  /** Selects an option in a mat-select identified by its accessible name. */
  async selectOption(combobox: string | RegExp, option: string | RegExp): Promise<void> {
    await this.page.getByRole('combobox', { name: combobox }).click();
    await this.page.getByRole('option', { name: option }).first().click();
  }

  /** Types into a mat-autocomplete and picks the matching option. */
  async autocomplete(input: Locator, query: string, option: string | RegExp): Promise<void> {
    await input.focus();
    await input.pressSequentially(query, { delay: 30 });
    await this.page.getByRole('option', { name: option }).first().click();
  }

  /** Waits for in-flight API calls to settle (Angular has no stable "idle" signal). */
  async settle(): Promise<void> {
    await this.page.waitForLoadState('networkidle');
  }
}

/** Formats an amount the way the UI renders it in French locale (e.g. "50 000"). */
export function frAmount(value: number): RegExp {
  const digits = Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '[\\s\\u00a0\\u202f]?');
  return new RegExp(digits);
}
