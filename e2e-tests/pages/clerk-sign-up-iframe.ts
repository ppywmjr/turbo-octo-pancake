import { expect, type Frame, type Locator, type Page } from '@playwright/test'

/**
 * Page object for the Clerk sign-up iframe.
 *
 * Clerk renders its sign-up UI in a cross-origin iframe (accounts.dev). The
 * first step ("Create your account") collects the email and password on a
 * single screen.
 *
 * NOTE: completing the sign-up requires passing the Cloudflare Turnstile bot
 * check that Clerk runs after "Continue", which does not resolve in headless
 * browsers. The e2e journeys therefore only assert that the sign-up flow
 * opens (the app-side contract) and complete the auth journey via the sign-in
 * flow instead (see ClerkSignInIframe).
 */
export class ClerkSignUpIframe {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** The Clerk sign-up iframe (accounts.dev), or null if not present yet. */
  private get frame(): Frame | null {
    return (
      this.page.frames().find((f) => f.url().includes('accounts.dev') && f.url().includes('/sign-up')) ??
      null
    )
  }

  /** Wait for the Clerk sign-up iframe to appear. */
  async waitForVisible(timeout?: number): Promise<void> {
    await expect.poll(() => this.frame !== null, { timeout }).toBe(true)
  }

  /** The "Create your account" heading (first sign-up step). */
  createAccountHeading(): Locator {
    return this.frame!.getByRole('heading', { name: 'Create your account' })
  }

  /** The email input on the first step. */
  emailField(): Locator {
    return this.frame!.locator('#emailAddress-field')
  }

  /** The password input on the first step. */
  passwordField(): Locator {
    return this.frame!.locator('#password-field')
  }
}
