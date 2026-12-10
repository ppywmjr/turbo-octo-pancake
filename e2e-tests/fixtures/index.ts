import { test as base, expect, type Page } from '@playwright/test'
import { ClerkSignInIframe } from '../pages/clerk-sign-in-iframe'

/**
 * Clerk "Test mode" credentials for the signed-in e2e journeys.
 *
 * Clerk Test mode (dashboard → Test mode) means no verification email/SMS is
 * ever sent, and any verification step — including the "new device" sign-in
 * check — is completed with the fixed test code below. This makes sign-in
 * deterministic and repeatable on every device without depending on any Clerk
 * dashboard security setting.
 *
 * The user is created once via the Clerk API; the `+clerk_test` subaddress is
 * what marks the address as a test email. (See the e2e setup notes in
 * e2e-tests/tests/activate-a-course.spec.ts.)
 */
export const TEST_EMAIL = 'e2e-activate-course+clerk_test@example.com'
export const TEST_PASSWORD = 'Sup3r-Secret-Pass-2026!'
export const TEST_VERIFICATION_CODE = '424242'

type SignedInFixtures = {
  /** A page already signed in as the Clerk test user (lands on the home page). */
  signedInPage: Page
}

export const test = base.extend<SignedInFixtures>({
  signedInPage: async ({ page }, use) => {
    // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
    // block the journey under test. Each test gets a fresh context with empty
    // localStorage, so this runs before every navigation.
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })

    // Trigger sign-in from the home page and complete it via Clerk Test mode.
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await new ClerkSignInIframe(page).signIn(TEST_EMAIL, TEST_PASSWORD, TEST_VERIFICATION_CODE)

    // The page is now signed in on the home page.
    // eslint-disable-next-line react-hooks/rules-of-hooks -- Playwright fixture `use`, not a React hook
    await use(page)
  },
})

export { expect }
