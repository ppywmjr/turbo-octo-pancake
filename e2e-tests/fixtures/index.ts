import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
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
 * e2e-tests/tests/activate-a-course.spec.ts.) The real-backend e2e seed
 * (reimagined-garbanzo/scripts/e2e/start-server.ts) looks this user up via the
 * Clerk API to seed its video progress, so the same email must exist in both.
 */
export const TEST_EMAIL = 'e2e-activate-course+clerk_test@example.com'
export const TEST_PASSWORD = 'Sup3r-Secret-Pass-2026!'
export const TEST_VERIFICATION_CODE = '424242'

/**
 * True when running against the real backend (`pnpm e2e:real`, which sets
 * E2E_BACKEND=real). The mock server isolates state per Clerk session (every
 * browser context starts fresh), while the real backend keys state per Clerk
 * user — and every journey signs in as the same test user. In real mode the
 * tests therefore run serially and `resetBackendState` restores the user's
 * seeded DB state before every test, reproducing the mock's fresh-session
 * semantics so the same specs pass against either backend.
 */
export const REAL_BACKEND = process.env.E2E_BACKEND === 'real'

/** The backend repo (sibling checkout), for the reset script in real mode. */
const BACKEND_DIR = resolve(process.env.E2E_BACKEND_DIR ?? '../reimagined-garbanzo')

function resetRealBackendState(): void {
  if (!REAL_BACKEND) return
  execFileSync('node', [join(BACKEND_DIR, 'scripts', 'e2e', 'reset-state.mjs')], {
    cwd: BACKEND_DIR,
    stdio: 'pipe',
  })
}

type SignedInFixtures = {
  /** A page already signed in as the Clerk test user (lands on the home page). */
  signedInPage: Page
  /**
   * Auto-fixture: restores the e2e user's seeded backend state before every
   * test in real-backend mode (no-op in mock mode — see resetRealBackendState).
   */
  resetBackendState: void
}

export const test = base.extend<SignedInFixtures>({
  // Auto-fixture: in real-backend mode, restore the e2e user's seeded state
  // (no subscriptions; seeded video progress) before every test — the same
  // starting point a fresh mock-server session gives in mock mode. No-op
  // otherwise. `signedInPage` depends on it explicitly so the reset always
  // happens before the fixture signs in.
  resetBackendState: [
    async ({}, use) => {
      resetRealBackendState()
      await use()
    },
    { auto: true, scope: 'test' },
  ],

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- destructured only to order the reset before sign-in
  signedInPage: async ({ page, resetBackendState }, use) => {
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