import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Page object for the cookie consent modal (see
 * app/components/molecules/CookieModal.tsx).
 *
 * The modal is a plain fixed overlay (no role="dialog") rendered in the main
 * document on every page except /policies/*. It is shown while
 * localStorage['cookie_consent_given'] !== 'true' and has not been dismissed.
 * There is no "Decline" button — the user either clicks "Continue" (accepts)
 * or navigates away (effectively declines).
 */
export class CookieModal {
  readonly page: Page

  /** The "Cookie Consent" heading (h2). */
  readonly heading: Locator
  /** The "Continue" (accept all) button. */
  readonly continueButton: Locator
  /** The modal card (the rounded panel holding the heading, text and button). */
  readonly modalCard: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole('heading', { name: 'Cookie Consent', level: 2 })
    this.continueButton = page.getByRole('button', { name: 'Continue', exact: true })
    this.modalCard = page.locator('div.rounded-2xl').filter({ has: this.heading })
  }

  /** Wait for the modal to become visible. */
  async waitForVisible(timeout?: number): Promise<void> {
    await expect(this.heading).toBeVisible({ timeout })
  }

  /** Assert the modal is not rendered. */
  async expectHidden(): Promise<void> {
    await expect(this.heading).toHaveCount(0)
  }

  /** Click "Continue" (accept all cookies). */
  async accept(): Promise<void> {
    await this.continueButton.click()
  }
}
