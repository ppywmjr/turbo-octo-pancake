import type { Locator, Page } from '@playwright/test'

/**
 * Page object for the static policy pages (see app/policies/).
 *
 * Both pages share the same chrome: a "Home" back link (ButtonBack) and a
 * page heading. They are fully static — no BFF or backend calls, no auth
 * checks — and the cookie modal never shows on them.
 */
export class PolicyPage {
  readonly page: Page

  /** The "Home" back link. */
  readonly backToHomeLink: Locator

  constructor(page: Page) {
    this.page = page
    // Scoped to <main>: the site header's nav also contains a "Home" link.
    this.backToHomeLink = page
      .locator('main')
      .getByRole('link', { name: 'Home', exact: true })
  }

  /** Navigate to the cookie policy page. */
  async gotoCookiePolicy(): Promise<void> {
    await this.page.goto('/policies/cookie-policy')
  }

  /** Navigate to the terms of use page. */
  async gotoTermsOfUse(): Promise<void> {
    await this.page.goto('/policies/terms-of-use')
  }

  /** The page heading (h1). */
  heading(name: string): Locator {
    return this.page.getByRole('heading', { name, level: 1 })
  }

  /** Click the "Home" back link. */
  async goHome(): Promise<void> {
    await this.backToHomeLink.click()
  }
}
