import { test, expect } from '../fixtures'
import { HomePage } from '../pages/home-page'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { CourseVideosPage } from '../pages/course-videos-page'
import {
  ACTIVATION_CODE,
  COURSE_NAME,
  WATCHED_VIDEO_TITLE,
  courseIdFromHref,
} from '../test-data'

/**
 * User Journey 10 — Error: Unauthorized Access
 *
 * A user tries to navigate directly to a course's videos page (or a video's
 * player page) without being signed in, or while signed in but without an
 * active subscription to that course. The app redirects to the home page with
 * `?error=unauthorized` and shows an error banner; the user can dismiss it,
 * fix the problem (sign in / subscribe), and retry.
 *
 * Spec: wireframe/user-journeys/error-unauthorized-access.html
 *
 * The videos/player routes are protected by the Clerk middleware (proxy.ts):
 *   - Scenario A (signed out): the visitor is redirected to Clerk's sign-in
 *     page, with a redirect back to the original video URL. (The wireframe
 *     shows the error page directly, but the middleware intercepts first —
 *     after signing in without a subscription the visitor reaches the same
 *     error state as Scenario B.)
 *   - Scenario B (signed in, no subscription): fetchCourseVideos() receives a
 *     401 from the backend and the app redirects to '/?error=unauthorized';
 *     the ErrorNotification component shows the banner.
 *
 * Both backends mirror the 401: the mock's /me/courses/[id]/videos routes
 * return 401 for sessions without a subscription (see mock-server/index.ts),
 * and the real backend does the same per user (its state is reset between
 * tests — see e2e-tests/fixtures/index.ts).
 *
 * The course id is backend-specific (slug vs UUID), so it is derived from the
 * home page's catalog card href (see e2e-tests/test-data.ts).
 */

const ERROR_MESSAGE =
  'You do not have permission to see that page. Please check that you are signed in and enrolled in the course for that page.'

/**
 * Scenario A only needs *a* video URL: the Clerk middleware redirects to
 * sign-in before the page (and thus the video id) is ever resolved, so the
 * value is never looked up by either backend. The signed-out locked syllabus
 * doesn't expose video ids, so there is nothing backend-neutral to derive.
 */
const ANY_VIDEO_ID = 'video-1'

test.describe('User Journey 10 — Error: Unauthorized Access', () => {
  // Pre-accept cookies so the consent modal (an orthogonal concern) doesn't
  // block the journey under test. Each test gets a fresh context with empty
  // localStorage, so this runs before every navigation.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })
  })

  test('signed out: a direct video URL redirects to sign-in', async ({ page }) => {
    // ── Scenario A: Not Signed In ──────────────────────────────────────────
    // Derive the backend-specific course id from the signed-out catalog, then
    // navigate directly to a video's player page (e.g. via a shared link).
    const home = new HomePage(page)
    await home.goto()
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )
    const videoUrl = `/courses/${courseId}/videos/${ANY_VIDEO_ID}`
    await page.goto(videoUrl)

    // The Clerk middleware protects the videos routes: a signed-out visitor is
    // redirected to Clerk's sign-in page.
    await page.waitForURL(
      (url) => url.hostname.endsWith('accounts.dev') && url.pathname.startsWith('/sign-in'),
    )

    // After signing in, the visitor is sent back to the video they requested.
    const redirectUrl = new URL(page.url()).searchParams.get('redirect_url') ?? ''
    expect(new URL(redirectUrl).pathname).toBe(videoUrl)
  })

  test('signed in without a subscription: the 401 redirects home with an error banner', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)

    // ── Scenario B: Signed In, No Subscription ─────────────────────────────
    // The user is signed in (has a JWT) but has no subscription to the
    // course: the backend responds 401 and the app redirects home with the
    // error. The course id is backend-specific — derive it from the card.
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )
    await page.goto(`/courses/${courseId}/videos`)
    await page.waitForURL('**/?error=unauthorized')

    // The error banner is shown… (scoped by name — Next.js also renders a
    // role="alert" route announcer)
    const alert = page.getByRole('alert', { name: 'Error' })
    await expect(alert).toBeVisible()
    await expect(alert.getByText('Error', { exact: true })).toBeVisible()
    await expect(alert).toContainText(ERROR_MESSAGE)

    // …on top of the signed-in home (the "Browse courses" grid — no courses).
    await expect(home.browseCoursesHeading).toBeVisible()
    await expect(home.myCoursesHeading).toHaveCount(0)

    // Visual: the unauthorized error banner.
    await expect(alert).toHaveScreenshot('error-unauthorized.png')

    // Dismiss removes the banner and cleans the URL.
    await page.getByRole('button', { name: 'Dismiss error notification' }).click()
    await expect(alert).toHaveCount(0)
    await page.waitForURL((url) => url.pathname === '/' && url.search === '')
  })

  test('after subscribing, retrying the original URL loads the videos page', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)
    const videos = new CourseVideosPage(page)

    // The course id is backend-specific — derive it from the catalog card.
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )
    const videosUrl = `/courses/${courseId}/videos`

    // ── Setup: the original URL fails (signed in, no subscription) ─────────
    await page.goto(videosUrl)
    await page.waitForURL('**/?error=unauthorized')
    await expect(page.getByRole('alert', { name: 'Error' })).toContainText(ERROR_MESSAGE)

    // ── Scenario C: Fix — Subscribe to the Course ──────────────────────────
    // Dismiss the error (returns to a clean home URL)…
    await page.getByRole('button', { name: 'Dismiss error notification' }).click()
    await page.waitForURL((url) => url.pathname === '/' && url.search === '')

    // …activate the course…
    await home.courseCard(COURSE_NAME).click()
    await page.waitForURL(`**/courses/${courseId}`)
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(ACTIVATION_CODE)
    await expect(courseDetail.videosHeading).toBeVisible()

    // …and retry the original URL — the backend now confirms access (200) and
    // the videos page loads (the first video card is present).
    await page.goto(videosUrl)
    await expect(videos.backToCourseLink).toBeVisible()
    await expect(videos.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(videos.videoCardByTitle(WATCHED_VIDEO_TITLE)).toBeVisible()
  })
})