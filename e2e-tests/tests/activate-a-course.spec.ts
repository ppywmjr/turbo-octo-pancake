import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'

/**
 * User Journey 1 — Activate a Course (Signed In)
 *
 * A signed-in user with no courses browses the catalog, opens a course, and
 * activates it with an activation code. After activation the course appears in
 * "My Courses" and the course detail shows the enrolled state.
 *
 * Spec: wireframe/user-journeys/activate-a-course.html
 *
 * Sign-in uses Clerk "Test mode" (see e2e-tests/fixtures/index.ts): a test
 * email + the fixed verification code `424242`, so no real email is sent and
 * the "new device" check is completed deterministically on every device. The
 * `+clerk_test` subaddress is what marks the address as a test email.
 *
 * One-time setup — the test user is created once via the Clerk API (re-run only
 * if the dev instance is reset). It uses the dev instance's secret key from .env:
 *
 *   curl -X POST -H "Authorization: Bearer $CLERK_SECRET_KEY" \
 *     --data-urlencode "email_address=e2e-activate-course+clerk_test@example.com" \
 *     --data-urlencode "password=Sup3r-Secret-Pass-2026!" \
 *     https://api.clerk.com/v1/users
 *
 * The mock server keeps course state per Clerk session token, so the four
 * device runs are isolated from each other (no shared-state collisions).
 *
 * Seeded mock data (mock-server/data.ts):
 *   - plan-flutter  "Flutters Online Training Programme"  £19.99 / month  (3 videos)
 *   - plan-free     "Free Starter Plan"                   Free            (no videos)
 * Any activation code subscribes to plan-flutter (local-dev simplification),
 * except codes starting with "INVALID", which the mock rejects with a 400
 * (see the invalid-activation-code journey).
 */

const COURSE_NAME = 'Flutters Online Training Programme'
const COURSE_ID = 'plan-flutter'
const COURSE_PRICE = '£19.99 / month'
const ACTIVATION_CODE = 'ANY-CODE-WORKS'

test.describe('User Journey 1 — Activate a Course (Signed In)', () => {
  test('activates a course with a code and sees the enrolled state', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)

    // ── Stage 1: Signed-in home, no courses ─────────────────────────────────
    await home.goto()

    // Signed in: the user menu is present in the header.
    await expect(page.getByRole('button', { name: 'Open user menu' })).toBeVisible()

    // No courses yet: the "Browse courses" grid is shown (no "My Courses").
    await expect(home.browseCoursesHeading).toBeVisible()
    await expect(home.myCoursesHeading).toHaveCount(0)

    // The course catalog card shows its price and links to the detail page.
    const flutterCard = home.courseCard(COURSE_NAME)
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', `/courses/${COURSE_ID}`)

    // Visual: the signed-in home with no courses (the "Browse courses" grid).
    // Screenshot the layout's <main> (the outer one) so the header/footer are
    // excluded; hide the dev-only Next.js indicator first so it can't flake.
    await home.hideDevIndicator()
    await expect(page.locator('main').first()).toHaveScreenshot('home-signed-in.png')

    // ── Stage 2: Course detail (not enrolled) ───────────────────────────────
    await flutterCard.click()
    await page.waitForURL(`**/courses/${COURSE_ID}`)

    // Course details (title, price) and the subscribe actions are shown.
    await expect(courseDetail.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(courseDetail.price(COURSE_PRICE)).toBeVisible()
    await expect(courseDetail.proceedToPaymentButton).toBeVisible()
    await expect(courseDetail.activateCodeButton).toBeVisible()

    // The syllabus is a locked preview (titles only, no links).
    await expect(courseDetail.syllabusHeading).toBeVisible()
    await expect(courseDetail.syllabus('Flutter Basics').getByRole('link')).toHaveCount(0)

    // ── Stage 3: Activate with a code ───────────────────────────────────────
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(ACTIVATION_CODE)

    // Activation succeeds (204) and the page refreshes into the enrolled state.
    await expect(courseDetail.continueLink).toBeVisible()
    await expect(courseDetail.viewAllVideosLink).toBeVisible()
    // The full syllabus is now shown with per-video links.
    await expect(courseDetail.syllabus('Flutter Basics').getByRole('link')).not.toHaveCount(0)

    // Visual: the enrolled course detail (Continue, View all videos, full
    // syllabus). Screenshot the <article> for the same dev-indicator reason.
    await expect(courseDetail.article).toHaveScreenshot('course-detail-enrolled.png')

    // ── Stage 4: Enrolled home ──────────────────────────────────────────────
    await home.goto()

    // "My Courses" now shows the enrolled course (card → the videos page).
    await expect(home.myCoursesHeading).toBeVisible()
    const myFlutterCard = home.courseCard(COURSE_NAME)
    await expect(myFlutterCard).toBeVisible()
    await expect(myFlutterCard).toHaveAttribute('href', `/courses/${COURSE_ID}/videos`)

    // "More courses" still shows the not-enrolled plan.
    await expect(home.moreCoursesHeading).toBeVisible()
    await expect(home.courseCard('Free Starter Plan')).toBeVisible()
  })
})
