import { test, expect } from '../fixtures'
import { expectScreenshot } from '../vrt'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import {
  ACTIVATION_CODE,
  COURSE_NAME,
  COURSE_PRICE,
  FREE_PLAN_NAME,
  courseIdFromHref,
} from '../test-data'

/**
 * User Journey 1 — Activate a Course (Signed In)
 *
 * A signed-in user with no courses browses the catalog, opens a course, and
 * activates it with an activation code. After activation the course appears in
 * "My Courses" and the course detail shows the enrolled state.
 *
 * Spec: wireframe/user-journeys/activate-a-course.html
 *
 * Runs against either backend (see playwright.config.ts): the mock server
 * (`pnpm e2e`) or the real backend + seeded test-container DB (`pnpm e2e:real`).
 * Both seed the same user-visible data (see e2e-tests/test-data.ts); the course
 * id differs per backend (slug vs UUID), so it is derived from the catalog
 * card's href rather than hardcoded.
 *
 * Sign-in uses Clerk "Test mode" (see e2e-tests/fixtures/index.ts): a test
 * email + the fixed verification code `424242`, so no real email is sent and
 * the "new device" check is completed deterministically on every device. The
 * `+clerk_test` subaddress is what marks the address as a test email.
 *
 * One-time setup — the test user is created once via the Clerk API (re-run only
 * if the dev instance is reset). It uses the dev instance's secret key from .env.development:
 *
 *   curl -X POST -H "Authorization: Bearer $CLERK_SECRET_KEY" \
 *     --data-urlencode "email_address=e2e-activate-course+clerk_test@example.com" \
 *     --data-urlencode "password=Sup3r-Secret-Pass-2026!" \
 *     https://api.clerk.com/v1/users
 *
 * State isolation: the mock server keeps course state per Clerk session token
 * (each device run gets a fresh session); the real backend keys state per Clerk
 * user, so the fixtures reset the user's DB state before every test and real
 * mode runs serially — either way each test starts from "signed in, no
 * courses".
 *
 * Seeded data (mock-server/data.ts / reimagined-garbanzo/scripts/e2e):
 *   - "Flutters Online Training Programme"  £19.99 / month  (3 videos)
 *   - "Free Starter Plan"                   Free            (no videos)
 * The activation code ANY-CODE-WORKS subscribes to the Flutter course (it is
 * seeded as a real code in the e2e DB; the mock accepts any code), except
 * codes starting with "INVALID", which both backends reject with a 400 (see
 * the invalid-activation-code journey).
 */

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
    await expect(flutterCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)
    // The course id is backend-specific (slug in the mock, UUID in the real
    // backend) — derive it from the card's href.
    const courseId = courseIdFromHref(await flutterCard.getAttribute('href'))

    // Visual: the signed-in home with no courses (the "Browse courses" grid).
    // Screenshot the layout's <main> (the outer one) so the header/footer are
    // excluded; hide the dev-only Next.js indicator first so it can't flake.
    await home.hideDevIndicator()
    await expectScreenshot(page.locator('main').first(), 'home-signed-in.png')

    // ── Stage 2: Course detail (not enrolled) ───────────────────────────────
    await flutterCard.click()
    await page.waitForURL(`**/courses/${courseId}`)

    // Course details (title, price) and the subscribe actions are shown.
    // ("Proceed to payment" is temporarily hidden — see SHOW_SUBSCRIBE_BUTTON
    // in SubscribeActions.tsx — so only "Have a code?" is asserted.)
    await expect(courseDetail.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(courseDetail.price(COURSE_PRICE)).toBeVisible()
    await expect(courseDetail.activateCodeButton).toBeVisible()

    // The videos are a locked preview grid (titles only, no links).
    await expect(courseDetail.syllabusHeading).toBeVisible()
    await expect(
      courseDetail.lockedVideoCard('Flutter Basics').getByRole('link'),
    ).toHaveCount(0)

    // ── Stage 3: Activate with a code ───────────────────────────────────────
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(ACTIVATION_CODE)

    // Activation succeeds (204) and the page refreshes into the enrolled state.
    // The locked preview grid is replaced by the "Videos" grid with per-video
    // links.
    await expect(courseDetail.videosHeading).toBeVisible()
    await expect(courseDetail.syllabusHeading).toHaveCount(0)
    await expect(courseDetail.videoCardByTitle('Flutter Basics').first()).toBeVisible()

    // Visual: the enrolled course detail (full-bleed banner + Videos grid).
    // Screenshot the layout's <main> so the banner is included; hide the dev
    // indicator for the same reason as above.
    await home.hideDevIndicator()
    await expectScreenshot(courseDetail.mainContent, 'course-detail-enrolled.png')

    // ── Stage 4: Enrolled home ──────────────────────────────────────────────
    await home.goto()

    // "My Courses" now shows the enrolled course (card → the detail page).
    await expect(home.myCoursesHeading).toBeVisible()
    const myFlutterCard = home.courseCard(COURSE_NAME)
    await expect(myFlutterCard).toBeVisible()
    await expect(myFlutterCard).toHaveAttribute('href', `/courses/${courseId}`)

    // "More courses" still shows the not-enrolled plan.
    await expect(home.moreCoursesHeading).toBeVisible()
    await expect(home.courseCard(FREE_PLAN_NAME)).toBeVisible()
  })
})