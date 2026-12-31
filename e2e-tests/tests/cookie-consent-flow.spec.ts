import { test, expect } from '../fixtures'
import { HomePage } from '../pages/home-page'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { VideoPlayerPage } from '../pages/video-player-page'
import { ClerkSignInIframe } from '../pages/clerk-sign-in-iframe'
import { CookieModal } from '../pages/cookie-modal'
import {
  TEST_EMAIL,
  TEST_PASSWORD,
  TEST_VERIFICATION_CODE,
} from '../fixtures'
import {
  ACTIVATION_CODE,
  COURSE_NAME,
  WATCHED_VIDEO_TITLE,
  courseIdFromHref,
} from '../test-data'

/**
 * User Journey 9 — Cookie Consent Flow
 *
 * First visit: the cookie modal appears as an overlay blocking all content.
 * The user either clicks "Continue" (accepts — consent is stored in
 * localStorage and YouTube players are enabled) or navigates away without
 * accepting (declines — the site works but YouTube players are blocked with a
 * placeholder). On subsequent visits the modal is not shown.
 *
 * Spec: wireframe/user-journeys/cookie-consent-flow.html
 *
 * Consent is stored client-side under the localStorage key
 * `cookie_consent_given` — no API calls are involved. The modal is rendered
 * by CookieModal.tsx on every page except /policies/*.
 *
 * NOTE: the "declined" stage needs a signed-in, enrolled user (the video
 * player page is gated), so that test accepts the modal on first visit (so it
 * doesn't block the auth flow), signs in and enrolls, and then removes the
 * stored consent to reach the "no consent" state.
 *
 * NOTE on playback: the "player enabled" assertion depends on the YouTube
 * IFrame API loading (an iframe is mounted into the player container), so it
 * needs network access to YouTube, like the other e2e journeys.
 *
 * Runs against either backend (see playwright.config.ts); both seed the same
 * videos for the course (see e2e-tests/test-data.ts). The course/video ids are
 * backend-specific (slugs vs UUIDs), so they are derived from the DOM rather
 * than hardcoded.
 */

// The localStorage key the app uses for consent (app/components/molecules/
// CookieModal.tsx). Inlined in the browser-side callbacks below — Node-side
// constants are not available inside page.evaluate/addInitScript.
const BLOCKED_MESSAGE = 'Cookie consent was rejected'

test.describe('User Journey 9 — Cookie Consent Flow', () => {
  test('first visit shows the modal; accepting stores consent and it never shows again', async ({
    page,
  }) => {
    const home = new HomePage(page)
    const cookieModal = new CookieModal(page)

    // ── Stage 1: First Visit — Cookie Modal Appears ────────────────────────
    // Fresh context: no consent stored, so the modal is shown on first load.
    await home.goto()
    await cookieModal.waitForVisible()

    // The modal explains the (third-party YouTube) cookies and links to the
    // policies.
    await expect(page.getByText(/third-party YouTube cookies/)).toBeVisible()
    await expect(page.getByText('Terms of Use', { exact: true })).toBeVisible()
    await expect(page.getByText('Cookie Policy', { exact: true })).toBeVisible()

    // The page content is rendered behind the overlay.
    await expect(home.coursesSectionHeading).toBeVisible()

    // Visual: the cookie consent modal.
    await expect(cookieModal.modalCard).toHaveScreenshot('cookie-consent-modal.png')

    // ── Stage 2a: User Accepts Cookies ─────────────────────────────────────
    await cookieModal.accept()

    // The modal is dismissed and the consent is stored client-side (no API
    // call).
    await cookieModal.expectHidden()
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('cookie_consent_given')))
      .toBe('true')

    // ── Stage 3: Subsequent Visits — No Modal ──────────────────────────────
    await home.goto()
    await cookieModal.expectHidden()
    await expect(home.coursesSectionHeading).toBeVisible()
  })

  test('declining keeps YouTube blocked until consent is given', async ({ page }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const activationModal = new ActivationCodeModal(page)
    const player = new VideoPlayerPage(page)
    const cookieModal = new CookieModal(page)

    // ── Setup: first visit — accept cookies, sign in, enroll ──────────────
    // The modal appears on first visit (no consent stored); accept it so it
    // doesn't block the auth flow. (It is removed below to reach the
    // "declined" state.)
    await page.goto('/')
    await cookieModal.waitForVisible()
    await cookieModal.accept()

    // The home hero's sign-in link (see e2e-tests/fixtures/index.ts).
    await page.getByTestId('home-sign-in').click()
    await new ClerkSignInIframe(page).signIn(TEST_EMAIL, TEST_PASSWORD, TEST_VERIFICATION_CODE)
    await page.waitForURL((url) => url.pathname === '/')

    // The course id is backend-specific (slug vs UUID) — derive it from the
    // catalog card's href.
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )

    await home.courseCard(COURSE_NAME).click()
    await page.waitForURL(`**/courses/${courseId}`)
    await courseDetail.activateCodeButton.click()
    await expect(activationModal.dialog).toBeVisible()
    await activationModal.activate(ACTIVATION_CODE)
    await expect(courseDetail.videosHeading).toBeVisible()

    // The watched video is never played by any test, so its state stays
    // deterministic. Its id is backend-specific — derive it from the enrolled
    // page's video card.
    const videoId = await courseDetail.videoIdByTitle(WATCHED_VIDEO_TITLE)

    // ── Stage 2b: User Declines Cookies ────────────────────────────────────
    // Remove the stored consent — equivalent to having navigated away without
    // clicking "Continue".
    await page.evaluate(() => localStorage.removeItem('cookie_consent_given'))

    // Open a video player page: the modal appears again (consent not given)…
    await player.goto(courseId, videoId)
    await cookieModal.waitForVisible()

    // …and the YouTube player is blocked: a placeholder explains why, and no
    // YouTube iframe (or IFrame API) is loaded.
    await expect(page.getByText(BLOCKED_MESSAGE)).toBeVisible()
    await expect.poll(() => page.frames().some((f) => f.url().includes('youtube'))).toBe(false)

    // ── Accepting consent enables the player ───────────────────────────────
    await cookieModal.accept()
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('cookie_consent_given')))
      .toBe('true')

    // The player checks consent on mount, so a reload picks up the new
    // consent: the YouTube player loads (an iframe is mounted) and the
    // placeholder is gone.
    await page.reload()
    await expect(page.getByText(BLOCKED_MESSAGE)).toHaveCount(0)
    await expect
      .poll(() => page.frames().some((f) => f.url().includes('youtube')), { timeout: 30_000 })
      .toBe(true)
    await expect(player.seekBar).toBeVisible()
  })

  test('the modal never shows on policy pages', async ({ page }) => {
    const cookieModal = new CookieModal(page)

    // Fresh context: no consent stored — yet the modal is suppressed on every
    // policy page. Wait for the page heading first so the negative assertion
    // runs after the page (and its client components) have rendered.
    await page.goto('/policies/cookie-policy')
    await expect(page.getByRole('heading', { name: 'Cookie & storage policy', level: 1 })).toBeVisible()
    await cookieModal.expectHidden()

    await page.goto('/policies/terms-of-use')
    await expect(page.getByRole('heading', { name: 'Terms of use', level: 1 })).toBeVisible()
    await cookieModal.expectHidden()
  })
})
