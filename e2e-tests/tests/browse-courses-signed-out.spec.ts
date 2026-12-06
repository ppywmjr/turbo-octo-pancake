import { test, expect } from '@playwright/test'

/**
 * User Journey 8 — Browse Courses (Signed Out)
 *
 * A signed-out visitor browses the course catalog on the home page and opens a
 * course's detail page, staying signed out the whole time.
 *
 * Spec: wireframe/user-journeys/browse-courses-signed-out.html
 *
 * Runs against the local mock server (started automatically by Playwright, see
 * playwright.config.ts). No real backend or Clerk account is needed for this
 * signed-out journey.
 *
 * The seeded mock data (mock-server/data.ts) has two plans:
 *   - plan-flutter  "Flutters Online Training Programme"  £19.99 / month  (3 videos)
 *   - plan-free     "Free Starter Plan"                   Free            (no videos)
 */

const COURSE_NAME = 'Flutters Online Training Programme'
const COURSE_ID = 'plan-flutter'
const COURSE_PRICE = '£19.99 / month'
const COURSE_DESCRIPTION = 'Master Flutter development from scratch with hands-on projects.'

test.describe('User Journey 8 — Browse Courses (Signed Out)', () => {
  // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
  // block the browsing journey under test. Each test gets a fresh context with
  // empty localStorage, so this runs before every navigation.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })
  })

  test('browses the catalog and opens a course detail page while staying signed out', async ({
    page,
  }) => {
    // ── Stage 1: Home (Signed Out) ──────────────────────────────────────────
    await page.goto('/')

    // Compact hero is shown.
    await expect(
      page.getByRole('heading', { name: 'Catherine Idalia', level: 1 }),
    ).toBeVisible()
    await expect(page.getByText('online dance courses')).toBeVisible()

    // The full course catalog is visible to signed-out visitors.
    await expect(page.getByRole('heading', { name: 'Courses', level: 2 })).toBeVisible()

    // Every course card shows its price and links to the course detail page.
    const flutterCard = page.getByRole('link', { name: COURSE_NAME })
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', `/courses/${COURSE_ID}`)

    // The free plan is also visible — every course is visible to everyone.
    const freeCard = page.getByRole('link', { name: 'Free Starter Plan' })
    await expect(freeCard).toBeVisible()
    await expect(freeCard).toContainText('Free')
    await expect(freeCard).toHaveAttribute('href', '/courses/plan-free')

    // Visual: the signed-out home (compact hero + full catalog). We screenshot
    // the layout's <main> (the outer one — the page renders a nested <main>)
    // rather than the full page, so the header/footer are excluded. The Next.js
    // dev indicator (rendered in nextjs-portal's shadow DOM, dev-only) is hidden
    // first so it can't make the shot flaky.
    await page.evaluate(() => {
      const portal = document.querySelector('nextjs-portal')
      if (portal) portal.style.display = 'none'
    })
    await expect(page.locator('main').first()).toHaveScreenshot('home-signed-out.png')

    // ── Stage 2: Course Detail (Signed Out) ─────────────────────────────────
    // Click the course card to open its detail page — still signed out.
    await flutterCard.click()
    await page.waitForURL(`**/courses/${COURSE_ID}`)

    // Course details (title, description, price) are shown.
    await expect(
      page.getByRole('heading', { name: COURSE_NAME, level: 2 }),
    ).toBeVisible()
    await expect(page.getByText(COURSE_DESCRIPTION)).toBeVisible()
    await expect(page.getByText(COURSE_PRICE)).toBeVisible()
    await expect(page.getByText('Billed per month')).toBeVisible()

    // The subscribe actions are available while signed out.
    await expect(page.getByRole('button', { name: 'Proceed to payment' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Activate code' })).toBeVisible()

    // The syllabus is shown as a locked preview (titles only, no links).
    // (Rendered as an h3 on the detail page.)
    await expect(
      page.getByRole('heading', { name: "What you'll learn", level: 3 }),
    ).toBeVisible()
    const syllabus = page.getByRole('list').filter({ hasText: 'Flutter Basics' })
    await expect(syllabus.getByText('Flutter Basics — Getting Started')).toBeVisible()
    await expect(syllabus.getByText('Flutter Basics — Widgets & Layouts')).toBeVisible()
    await expect(syllabus.getByText('Flutter Basics — State Management')).toBeVisible()

    // Locked syllabus items are NOT links — the videos require enrollment.
    await expect(syllabus.getByRole('link')).toHaveCount(0)

    // Still signed out / not enrolled — the enrolled-only actions are absent.
    await expect(page.getByRole('link', { name: 'Continue' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'View all videos' })).toHaveCount(0)

    // Visual: the signed-out course detail (price, subscribe actions, locked
    // syllabus). Screenshot the <article> for the same dev-indicator reason.
    await expect(page.locator('article')).toHaveScreenshot('course-detail-signed-out.png')
  })

  test('clicking a subscribe action while signed out prompts sign-in first', async ({ page }) => {
    await page.goto(`/courses/${COURSE_ID}`)

    // Signed out: "Proceed to payment" prompts the user to sign in first.
    await page.getByRole('button', { name: 'Proceed to payment' }).click()

    // Clerk opens its sign-in modal.
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 15_000 })

    // Visual: the sign-in prompt shown to a signed-out visitor.
    await expect(dialog).toHaveScreenshot('clerk-sign-in-modal.png')
  })
})
