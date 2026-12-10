import { test, expect } from '@playwright/test'
import { HomePage } from '../pages/home-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ClerkSignInModal } from '../pages/clerk-sign-in-modal'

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
    const home = new HomePage(page)
    const courseDetail = new CourseDetailPage(page)

    // ── Stage 1: Home (Signed Out) ──────────────────────────────────────────
    await home.goto()

    // Compact hero is shown.
    await expect(home.heroHeading).toBeVisible()
    await expect(home.tagline).toBeVisible()

    // The full course catalog is visible to signed-out visitors.
    await expect(home.coursesSectionHeading).toBeVisible()

    // Every course card shows its price and links to the course detail page.
    const flutterCard = home.courseCard(COURSE_NAME)
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', `/courses/${COURSE_ID}`)

    // The free plan is also visible — every course is visible to everyone.
    const freeCard = home.courseCard('Free Starter Plan')
    await expect(freeCard).toBeVisible()
    await expect(freeCard).toContainText('Free')
    await expect(freeCard).toHaveAttribute('href', '/courses/plan-free')

    // Visual: the signed-out home (compact hero + full catalog). We screenshot
    // the layout's <main> (the outer one — the page renders a nested <main>)
    // rather than the full page, so the header/footer are excluded. The Next.js
    // dev indicator (rendered in nextjs-portal's shadow DOM, dev-only) is hidden
    // first so it can't make the shot flaky.
    await home.hideDevIndicator()
    await expect(home.mainContent).toHaveScreenshot('home-signed-out.png')

    // ── Stage 2: Course Detail (Signed Out) ─────────────────────────────────
    // Click the course card to open its detail page — still signed out.
    await home.openCourse(COURSE_NAME)
    await page.waitForURL(`**/courses/${COURSE_ID}`)

    // Course details (title, description, price) are shown.
    await expect(courseDetail.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(courseDetail.description(COURSE_DESCRIPTION)).toBeVisible()
    await expect(courseDetail.price(COURSE_PRICE)).toBeVisible()
    await expect(courseDetail.billingInfo('Billed per month')).toBeVisible()

    // The subscribe actions are available while signed out.
    await expect(courseDetail.proceedToPaymentButton).toBeVisible()
    await expect(courseDetail.activateCodeButton).toBeVisible()

    // The syllabus is shown as a locked preview (titles only, no links).
    // (Rendered as an h3 on the detail page.)
    await expect(courseDetail.syllabusHeading).toBeVisible()
    await expect(courseDetail.syllabusItem('Flutter Basics — Getting Started')).toBeVisible()
    await expect(courseDetail.syllabusItem('Flutter Basics — Widgets & Layouts')).toBeVisible()
    await expect(courseDetail.syllabusItem('Flutter Basics — State Management')).toBeVisible()

    // Locked syllabus items are NOT links — the videos require enrollment.
    await expect(courseDetail.syllabus('Flutter Basics').getByRole('link')).toHaveCount(0)

    // Still signed out / not enrolled — the enrolled-only actions are absent.
    await expect(courseDetail.continueLink).toHaveCount(0)
    await expect(courseDetail.viewAllVideosLink).toHaveCount(0)

    // Visual: the signed-out course detail (price, subscribe actions, locked
    // syllabus). Screenshot the <article> for the same dev-indicator reason.
    await expect(courseDetail.article).toHaveScreenshot('course-detail-signed-out.png')
  })

  test('clicking a subscribe action while signed out prompts sign-in first', async ({ page }) => {
    const courseDetail = new CourseDetailPage(page)
    const signInModal = new ClerkSignInModal(page)

    await courseDetail.goto(COURSE_ID)

    // Signed out: "Proceed to payment" prompts the user to sign in first.
    await courseDetail.clickProceedToPayment()

    // Clerk opens its sign-in modal. (No screenshot assertion: the modal is
    // Clerk's hosted UI, which Clerk can change at any time — the app-side
    // contract is that the sign-in prompt opens.)
    await signInModal.waitForVisible(15_000)
  })
})
