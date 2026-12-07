import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Page object for the Clerk sign-in modal.
 *
 * Clerk renders its own sign-in UI in a dialog when a signed-out visitor
 * triggers a sign-in-required action (see app/components/molecules/SubscribeActions.tsx).
 */
export class ClerkSignInModal {
  readonly page: Page

  /** The Clerk sign-in dialog. */
  readonly dialog: Locator

  constructor(page: Page) {
    this.page = page
    this.dialog = page.getByRole('dialog')
  }

  /** Wait for the dialog to become visible. */
  async waitForVisible(timeout?: number): Promise<void> {
    await expect(this.dialog).toBeVisible({ timeout })
  }
}
