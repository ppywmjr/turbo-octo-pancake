// The shared fixture's test (not @playwright/test's) so the Clerk static-asset
// cache auto-fixture applies — the app shell loads Clerk's UI on every page.
import { test, expect } from '../fixtures'
import { HomePage } from '../pages/home-page'
import { PolicyPage } from '../pages/policy-page'

/**
 * User Journey 11 — Browse Policies
 *
 * A user clicks the footer links to read the cookie policy and terms of use
 * pages, then returns to the app. The pages are fully static — no BFF or
 * backend calls, no auth checks — and the cookie modal never shows on them.
 *
 * Spec: wireframe/user-journeys/browse-policies.html
 *
 * The footer (app/components/templates/Footer.tsx) is present on every page
 * with two links: "Cookie policy" → /policies/cookie-policy and "Terms of
 * use" → /policies/terms-of-use.
 *
 * Visual states: the policy pages are long static text pages, so this spec
 * asserts their content rather than baselining screenshots.
 */

test.describe('User Journey 11 — Browse Policies', () => {
  // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
  // block the browsing journey under test. Each test gets a fresh context
  // with empty localStorage, so this runs before every navigation.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })
  })

  test('reads the cookie policy from the footer and returns home', async ({ page }) => {
    const home = new HomePage(page)
    const policy = new PolicyPage(page)

    // ── Stage 1: Any Page — Footer Links ───────────────────────────────────
    await home.goto()

    // The footer shows both policy links.
    const cookiePolicyLink = page.getByRole('link', { name: 'Cookie policy', exact: true })
    const termsLink = page.getByRole('link', { name: 'Terms of use', exact: true })
    await expect(cookiePolicyLink).toBeVisible()
    await expect(termsLink).toBeVisible()
    await expect(cookiePolicyLink).toHaveAttribute('href', '/policies/cookie-policy')
    await expect(termsLink).toHaveAttribute('href', '/policies/terms-of-use')

    // ── Stage 2: Cookie Policy Page ────────────────────────────────────────
    // Track client-side API requests while the page loads — the static policy
    // page must not make any. Only the app's own BFF calls count: cross-origin
    // traffic (Clerk's frontend API, and the home hero's YouTube iframe whose
    // telemetry URLs contain "/api/stats/...") must not fail this assertion.
    const appOrigin = new URL(page.url()).origin
    const apiRequests: string[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.origin === appOrigin && url.pathname.startsWith('/api/')) {
        apiRequests.push(req.url())
      }
    })

    await cookiePolicyLink.click()
    await page.waitForURL('**/policies/cookie-policy')

    // The static policy page renders for any visitor (signed out here).
    await expect(policy.heading('Cookie & storage policy')).toBeVisible()
    await expect(policy.backToHomeLink).toBeVisible()
    // The page explains the storage it uses (e.g. the consent key itself).
    await expect(page.getByText('cookie_consent_given')).toBeVisible()

    // No client-side API calls were made to render the page.
    expect(apiRequests).toEqual([])

    // ── Return: the back link goes home ────────────────────────────────────
    await policy.goHome()
    await page.waitForURL((url) => url.pathname === '/')
    await expect(home.coursesSectionHeading).toBeVisible()
  })

  test('reads the terms of use from the footer and returns home', async ({ page }) => {
    const home = new HomePage(page)
    const policy = new PolicyPage(page)

    // ── Stage 1: Any Page — Footer Links ───────────────────────────────────
    await home.goto()
    const termsLink = page.getByRole('link', { name: 'Terms of use', exact: true })
    await expect(termsLink).toBeVisible()

    // ── Stage 3: Terms of Use Page ─────────────────────────────────────────
    // Same-origin-only filter — see the cookie-policy test above.
    const appOrigin = new URL(page.url()).origin
    const apiRequests: string[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.origin === appOrigin && url.pathname.startsWith('/api/')) {
        apiRequests.push(req.url())
      }
    })

    await termsLink.click()
    await page.waitForURL('**/policies/terms-of-use')

    // The static terms page renders for any visitor (signed out here).
    await expect(policy.heading('Terms of use')).toBeVisible()
    await expect(page.getByText('Last updated: 21st November 2026')).toBeVisible()
    await expect(policy.backToHomeLink).toBeVisible()
    // The terms cover subscriptions and acceptable use.
    await expect(page.getByRole('heading', { name: '1. Who we are' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '6. Acceptable use' })).toBeVisible()

    // No client-side API calls were made to render the page.
    expect(apiRequests).toEqual([])

    // ── Return: the back link goes home ────────────────────────────────────
    await policy.goHome()
    await page.waitForURL((url) => url.pathname === '/')
    await expect(home.coursesSectionHeading).toBeVisible()
  })
})
