import { expect, type Frame, type Page } from '@playwright/test'

/**
 * Page object for the Clerk sign-in iframe.
 *
 * Clerk renders its sign-in UI in a cross-origin iframe (accounts.dev), NOT a
 * main-document dialog — so `ClerkSignInModal` (which targets `getByRole('dialog')`)
 * does not match it. This object drives that iframe to complete a sign-in using
 * Clerk "Test mode" credentials:
 *
 *   - Test email: any address with the `+clerk_test` subaddress.
 *   - Test verification code: `424242` — no email/SMS is ever sent, and any
 *     verification step (including the "new device" sign-in check) is completed
 *     with this fixed code.
 *
 * This makes sign-in fully deterministic and repeatable on every device without
 * depending on any Clerk dashboard security setting.
 */
export class ClerkSignInIframe {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** The Clerk sign-in iframe (accounts.dev), or null if not present yet. */
  private get frame(): Frame | null {
    return this.page.frames().find((f) => f.url().includes('accounts.dev')) ?? null
  }

  /** Wait for the Clerk sign-in iframe to appear. */
  async waitForVisible(timeout?: number): Promise<void> {
    await expect
      .poll(() => this.frame?.url().includes('/sign-in') ?? false, { timeout })
      .toBe(true)
  }

  /**
   * Complete the sign-in flow: email + password, then the "new device"
   * verification code (Clerk Test mode). Resolves once the app is signed in
   * (the page has navigated away from accounts.dev).
   */
  async signIn(email: string, password: string, verificationCode: string): Promise<void> {
    await this.waitForVisible()
    const frame = this.frame!

    await frame.locator('#identifier-field').fill(email)
    await frame.locator('#password-field').fill(password)
    await frame.getByRole('button', { name: 'Continue', exact: true }).click()

    // After the password step Clerk either shows the "new device" verification
    // step or redirects straight to the app. Handle both.
    const outcome = await this.waitForFactorTwoOrRedirect(15_000)
    if (outcome === 'factor-two') {
      await this.completeVerification(verificationCode)
    }
  }

  /**
   * Complete the "new device" verification with the test code.
   *
   * The factor-two step auto-sends the (test) code on load, but verifying
   * before that send registers fails with "You need to send a verification
   * code before attempting to verify" (more likely on slower engines). Retry
   * with a growing wait until the app redirect happens.
   */
  private async completeVerification(verificationCode: string): Promise<void> {
    const maxAttempts = 4
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const codeFrame = this.frame
      if (!codeFrame || !codeFrame.url().includes('factor-two')) {
        // Already redirected (or no longer on the factor-two step).
        await this.waitForAppRedirect(15_000)
        return
      }
      const codeInput = codeFrame.getByRole('textbox', { name: 'Enter verification code' })
      await codeInput.waitFor({ state: 'visible', timeout: 10_000 })
      // Give the auto-send time to register before we attempt to verify.
      await this.page.waitForTimeout(attempt === 1 ? 1000 : 1500)
      await codeInput.fill(verificationCode)
      // The click triggers a cross-origin navigation; race it against the URL
      // change so a navigation-detached click doesn't throw. Short timeout on
      // purpose: the redirect below is the success signal, and the retry loop
      // re-clicks — a click that detaches mid-navigation should fail fast
      // instead of burning the global 20s actionTimeout before the .catch.
      const click = codeFrame
        .getByRole('button', { name: 'Continue', exact: true })
        .click({ timeout: 3_000 })
      const redirected = await this.waitForAppRedirect(8_000)
        .then(() => true)
        .catch(() => false)
      await click.catch(() => {})
      if (redirected) return
      // Not redirected — the send likely hadn't registered yet. Retry.
    }
    throw new Error('Failed to complete the new-device verification after retries')
  }

  /** Poll for the "new device" step or a direct redirect to the app. */
  private async waitForFactorTwoOrRedirect(timeout: number): Promise<'factor-two' | 'redirected'> {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if (!this.page.url().includes('accounts.dev')) return 'redirected'
      if (this.frame?.url().includes('factor-two')) return 'factor-two'
      await this.page.waitForTimeout(150)
    }
    throw new Error(
      `Timed out waiting for the new-device step or app redirect (url: ${this.page.url()})`,
    )
  }

  /** Wait until the page has navigated back to the app (off accounts.dev). */
  private async waitForAppRedirect(timeout: number): Promise<void> {
    await this.page.waitForURL((url) => !url.hostname.includes('accounts.dev'), { timeout })
  }
}
