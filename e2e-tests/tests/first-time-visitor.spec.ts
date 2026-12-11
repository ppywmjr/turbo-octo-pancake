import { test, expect } from '../fixtures'
import { HomePage } from '../pages/home-page'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { ClerkSignInIframe } from '../pages/clerk-sign-in-iframe'
import { ClerkSignUpIframe } from '../pages/clerk-sign-up-iframe'
import { TEST_EMAIL, TEST_PASSWORD, TEST_VERIFICATION_CODE } from '../fixtures'
import { COURSE_NAME, COURSE_PRICE, FREE_PLAN_NAME } from '../test-data'

/**
 * User Journey 7 — First-Time Visitor (Signed Out)
 *
 * A new visitor lands on the site, sees the compact hero plus the full course
 * catalog, and authenticates via Clerk ("Sign up now" or "Sign in"). Clerk
 * redirects to "/" and the signed-in home page renders (a "Browse courses"
 * grid — a new user has no courses).
 *
 * Spec: wireframe/user-journeys/first-time-visitor.html
 *
 * Runs against either backend (see playwright.config.ts) — both seed the same
 * catalog (see e2e-tests/test-data.ts), and the course ids are backend-
 * specific (slug vs UUID), so they are derived from the cards' hrefs.
 *
 * Clerk notes (see e2e-tests/fixtures/index.ts):
 *   - Sign-in uses Clerk "Test mode": the test email + the fixed verification
 *     code `424242`, so no real email is sent and the "new device" check is
 *     completed deterministically on every device.
 *   - Sign-up: the Clerk instance runs a Cloudflare Turnstile bot check after
 *     the "Create your account" step, which does not resolve in headless
 *     browsers. The sign-up stage is therefore only asserted to *open* the
 *     Clerk sign-up flow (the app-side contract); the auth → redirect journey
 *     is completed via the sign-in flow instead.
 *
 * Visual states: the signed-out home and the signed-in home (no courses) are
 * the same screens baselined by the browse-courses-signed-out and
 * activate-a-course journeys, so this spec adds no new screenshots.
 */

test.describe('User Journey 7 — First-Time Visitor (Signed Out)', () => {
  // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
  // block the journey under test. Each test gets a fresh context with empty
  // localStorage, so this runs before every navigation.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })
  })

  test('lands on the signed-out home with the hero and the full course catalog', async ({
    page,
  }) => {
    const home = new HomePage(page)

    // ── Stage 1: Land on Home — Signed Out ─────────────────────────────────
    await home.goto()

    // Compact hero: brand name + tagline + both auth CTAs.
    await expect(home.heroHeading).toBeVisible()
    await expect(home.tagline).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign up now' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()

    // The full course catalog is visible to signed-out visitors — every
    // course is visible to everyone.
    await expect(home.coursesSectionHeading).toBeVisible()

    // Every course card shows its price and links to the course detail page
    // (the place to subscribe). The course ids are backend-specific — assert
    // the link shape rather than a hardcoded id.
    const flutterCard = home.courseCard(COURSE_NAME)
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)

    const freeCard = home.courseCard(FREE_PLAN_NAME)
    await expect(freeCard).toBeVisible()
    await expect(freeCard).toContainText('Free')
    await expect(freeCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)
  })

  test('clicking "Sign up now" opens the Clerk sign-up flow', async ({ page }) => {
    const home = new HomePage(page)
    const signUp = new ClerkSignUpIframe(page)

    // ── Stage 2a: Sign Up (Clerk) ──────────────────────────────────────────
    await home.goto()
    await page.getByRole('button', { name: 'Sign up now' }).click()

    // Clerk opens its sign-up flow in a cross-origin iframe (accounts.dev).
    await signUp.waitForVisible(15_000)

    // The first step collects email + password ("Create your account").
    await expect(signUp.createAccountHeading()).toBeVisible()
    await expect(signUp.emailField()).toBeVisible()
    await expect(signUp.passwordField()).toBeVisible()
  })

  test('signing in redirects to the signed-in home', async ({ page }) => {
    const home = new HomePage(page)
    const signedInHome = new HomeSignedInPage(page)

    // ── Stage 2b: Sign In (Clerk) ──────────────────────────────────────────
    await home.goto()
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await new ClerkSignInIframe(page).signIn(TEST_EMAIL, TEST_PASSWORD, TEST_VERIFICATION_CODE)

    // ── Stage 3: Redirected to Signed-In Home ──────────────────────────────
    // Clerk redirected to "/" (forceRedirectUrl); the server now detects a
    // userId and renders the signed-in home.
    await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 })

    // Signed in: the user menu is present in the header.
    await expect(page.getByRole('button', { name: 'Open user menu' })).toBeVisible()

    // No courses yet: the "Browse courses" grid is shown (no "My Courses").
    await expect(signedInHome.browseCoursesHeading).toBeVisible()
    await expect(signedInHome.myCoursesHeading).toHaveCount(0)

    // Every course is listed, each linking to its detail page (the place to
    // subscribe) — ready for the user to subscribe to their first course. The
    // course id is backend-specific — derive it from the card's href.
    const flutterCard = signedInHome.courseCard(COURSE_NAME)
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)
    await expect(signedInHome.courseCard(FREE_PLAN_NAME)).toBeVisible()
  })
})