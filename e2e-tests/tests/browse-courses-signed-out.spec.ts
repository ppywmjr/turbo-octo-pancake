// The shared fixture's test (not @playwright/test's) so the Clerk static-asset
// cache auto-fixture applies — the signed-out home still loads Clerk's UI.
import { test, expect } from '../fixtures'
import { expectScreenshot } from '../vrt'
import { HomePage } from '../pages/home-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { VideoPlayerPage } from '../pages/video-player-page'
import { ClerkSignInModal } from '../pages/clerk-sign-in-modal'
import { stubYouTube } from '../youtube-stub'
import {
  COURSE_DESCRIPTION,
  COURSE_NAME,
  COURSE_PRICE,
  FREE_COURSE_VIDEO_TITLES,
  FREE_PLAN_NAME,
  IN_PROGRESS_VIDEO_TITLE,
  UNTOUCHED_VIDEO_TITLE,
  WATCHED_VIDEO_TITLE,
  courseIdFromHref,
  videoIdFromHref,
} from '../test-data'

/**
 * User Journey 8 — Browse Courses (Signed Out)
 *
 * A signed-out visitor browses the course catalog on the home page and opens a
 * course's detail page, staying signed out the whole time.
 *
 * Runs against either backend (see playwright.config.ts) — this signed-out
 * journey needs no sign-in. Both seed the same catalog (see
 * e2e-tests/test-data.ts):
 *   - "Flutters Online Training Programme"  £19.99 / month  (3 videos)
 *   - "Free Starter Plan"                   Free            (no videos)
 *
 * The course ids are backend-specific (the mock uses slugs like
 * "plan-flutter", the real backend UUIDs), so they are derived from the
 * catalog cards' hrefs rather than hardcoded.
 */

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

    // The full course catalog is visible to signed-out visitors.
    await expect(home.coursesSectionHeading).toBeVisible()

    // Every course card shows its price and links to the course detail page.
    // The course id is backend-specific — derive it from the card's href.
    const flutterCard = home.courseCard(COURSE_NAME)
    await expect(flutterCard).toBeVisible()
    await expect(flutterCard).toContainText(COURSE_PRICE)
    await expect(flutterCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)
    const courseId = courseIdFromHref(await flutterCard.getAttribute('href'))

    // The free plan is also visible — every course is visible to everyone.
    const freeCard = home.courseCard(FREE_PLAN_NAME)
    await expect(freeCard).toBeVisible()
    await expect(freeCard).toContainText('Free')
    await expect(freeCard).toHaveAttribute('href', /^\/courses\/[^/]+$/)

    // Visual: the signed-out home (auth CTAs + full catalog). We screenshot
    // the layout's <main> (the outer one — the page renders a nested <main>)
    // rather than the full page, so the header/footer are excluded. The Next.js
    // dev indicator (rendered in nextjs-portal's shadow DOM, dev-only) is hidden
    // first so it can't make the shot flaky.
    await home.hideDevIndicator()
    // The hero's looping YouTube embed is decorative and never renders the
    // same frame twice — mask the whole hero band so the baseline is
    // deterministic. The catalog below is what this journey baselines.
    await expectScreenshot(home.mainContent, 'home-signed-out.png', {
      mask: [home.page.getByTestId('home-hero')],
    })

    // ── Stage 2: Course Detail (Signed Out) ─────────────────────────────────
    // Click the course card to open its detail page — still signed out.
    await home.openCourse(COURSE_NAME)
    await page.waitForURL(`**/courses/${courseId}`)

    // Course details (title, description, price) are shown.
    await expect(courseDetail.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(courseDetail.description(COURSE_DESCRIPTION)).toBeVisible()
    await expect(courseDetail.price(COURSE_PRICE)).toBeVisible()
    await expect(courseDetail.billingInfo('Billed per month')).toBeVisible()

    // The subscribe actions are available while signed out. ("Proceed to
    // payment" is temporarily hidden — see SHOW_SUBSCRIBE_BUTTON in
    // SubscribeActions.tsx — so only "Have a code?" is asserted.)
    await expect(courseDetail.activateCodeButton).toBeVisible()

    // The videos are shown as a locked preview grid (titles only, no links).
    // (Rendered as an h3 on the detail page.)
    await expect(courseDetail.syllabusHeading).toBeVisible()
    await expect(courseDetail.lockedVideoCard(WATCHED_VIDEO_TITLE)).toBeVisible()
    await expect(courseDetail.lockedVideoCard(IN_PROGRESS_VIDEO_TITLE)).toBeVisible()
    await expect(courseDetail.lockedVideoCard(UNTOUCHED_VIDEO_TITLE)).toBeVisible()

    // Locked preview cards are NOT links — the videos require enrollment.
    await expect(
      courseDetail.lockedVideoCard('Flutter Basics').getByRole('link'),
    ).toHaveCount(0)

    // Still signed out / not enrolled — the enrolled-only Videos grid is absent.
    await expect(courseDetail.videosHeading).toHaveCount(0)

    // Visual: the signed-out course detail (full-bleed banner, price,
    // subscribe actions, locked video preview grid). Screenshot the layout's
    // <main> so the banner is included; hide the dev indicator first for the
    // same reason as above.
    await home.hideDevIndicator()
    await expectScreenshot(courseDetail.mainContent, 'course-detail-signed-out.png')
  })

  test('watches the free course with prev/next navigation and the Find your next course band', async ({
    page,
  }) => {
    const home = new HomePage(page)
    const courseDetail = new CourseDetailPage(page)
    const player = new VideoPlayerPage(page)
    const [firstTitle, secondTitle] = FREE_COURSE_VIDEO_TITLES

    // This journey asserts navigation, not playback — serve the deterministic
    // player shim so the watch pages don't hit the real YouTube CDN.
    await stubYouTube(page)

    // ── Stage 1: Free course detail (Signed Out) ──────────────────────────
    await home.goto()
    await home.openCourse(FREE_PLAN_NAME)

    // Every lesson of a free course is open — the preview grid links to the
    // player pages instead of showing padlocks.
    const firstCard = courseDetail.videoCardByTitle(firstTitle)
    await expect(firstCard).toBeVisible()
    const freeCourseId = courseIdFromHref(new URL(page.url()).pathname)

    // "Find your next course" band at the bottom: the payable course, minus
    // this free one (free plans are not payable subscriptions).
    await expect(courseDetail.suggestionsHeading).toBeVisible()
    await expect(courseDetail.suggestionCard(COURSE_NAME)).toBeVisible()

    // ── Stage 2: First video — no Previous, Next points at lesson two ─────
    const firstVideoId = await courseDetail.videoIdByTitle(firstTitle)
    await courseDetail.openVideo(freeCourseId, firstVideoId)
    await page.waitForURL(`**/courses/${freeCourseId}/videos/${firstVideoId}`)

    await expect(player.heading(FREE_PLAN_NAME, firstTitle)).toBeVisible()
    // A free video needs no subscription — no unlock CTA on the page.
    await expect(page.getByText(/this is a free preview/i)).toHaveCount(0)

    // First video of the course: only "Next video" is offered.
    await expect(player.prevVideoLink()).toHaveCount(0)
    const nextLink = player.nextVideoLink()
    await expect(nextLink).toBeVisible()
    const secondVideoId = videoIdFromHref(await nextLink.getAttribute('href'))

    // The band also lives on the watch page, below the player.
    await expect(
      page.getByRole('heading', { name: 'Find your next course', level: 3 }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: COURSE_NAME })).toBeVisible()

    // ── Stage 3: Second video — Previous points back, no Next ─────────────
    await nextLink.click()
    await page.waitForURL(`**/courses/${freeCourseId}/videos/${secondVideoId}`)

    await expect(player.heading(FREE_PLAN_NAME, secondTitle)).toBeVisible()
    const prevLink = player.prevVideoLink()
    await expect(prevLink).toBeVisible()
    expect(videoIdFromHref(await prevLink.getAttribute('href'))).toBe(firstVideoId)
    await expect(player.nextVideoLink()).toHaveCount(0)
  })

  test('drops the "video" word from the prev/next buttons on narrow viewports', async ({
    page,
  }) => {
    const home = new HomePage(page)
    const courseDetail = new CourseDetailPage(page)
    const player = new VideoPlayerPage(page)
    const [firstTitle, secondTitle] = FREE_COURSE_VIDEO_TITLES

    await stubYouTube(page)

    await home.goto()
    await home.openCourse(FREE_PLAN_NAME)
    // Wait for the client-side navigation to land before reading the URL —
    // otherwise page.url() can still be "/" mid-click.
    await page.waitForURL(/\/courses\/[^/]+$/)
    const freeCourseId = courseIdFromHref(new URL(page.url()).pathname)

    // ── First video: only "Next" is offered ─────────────────────────────
    const firstVideoId = await courseDetail.videoIdByTitle(firstTitle)
    await courseDetail.openVideo(freeCourseId, firstVideoId)
    await page.waitForURL(`**/courses/${freeCourseId}/videos/${firstVideoId}`)

    // Viewport-independent: the accessible name always includes "video".
    const nextLink = player.nextVideoLink()
    await expect(nextLink).toBeVisible()
    await expect(nextLink).toContainText('Next')

    // Phone widths (iPhone 13 = 390, Pixel 7 = 412): the " video" word is
    // hidden below 400px. "Next" alone still renders.
    for (const width of [375, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(player.nextVideoWord()).toBeHidden()
      await expect(nextLink).toContainText('Next')
    }

    // 400px is the breakpoint — the word appears.
    await page.setViewportSize({ width: 400, height: 800 })
    await expect(player.nextVideoWord()).toBeVisible()

    // ── Second video: only "Previous" is offered ─────────────────────────
    // Capture the target id before clicking — on the second video the Next
    // button no longer exists, so its href can't be read afterwards.
    const secondVideoId = videoIdFromHref(await nextLink.getAttribute('href'))
    await nextLink.click()
    await page.waitForURL(`**/courses/${freeCourseId}/videos/${secondVideoId}`)

    const prevLink = player.prevVideoLink()
    await expect(prevLink).toBeVisible()
    await expect(prevLink).toContainText('Previous')

    // Previous is the longer word, so it keeps " video" hidden up to 480px —
    // at 430px Next would show the word, Previous must not.
    await page.setViewportSize({ width: 430, height: 800 })
    await expect(player.prevVideoWord()).toBeHidden()

    // 480px is its breakpoint — the word appears.
    await page.setViewportSize({ width: 480, height: 800 })
    await expect(player.prevVideoWord()).toBeVisible()
  })

  test('clicking a subscribe action while signed out prompts sign-in first', async ({ page }) => {
    const home = new HomePage(page)
    const courseDetail = new CourseDetailPage(page)
    const signInModal = new ClerkSignInModal(page)

    // Derive the backend-specific course id from the catalog card.
    await home.goto()
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )

    await courseDetail.goto(courseId)

    // Signed out: the subscribe actions are visible ("Proceed to payment"
    // and "Have a code?") and prompt the user to sign in first. This spec
    // exercises the activation-code path.
    await courseDetail.activateCodeButton.click()

    // Clerk opens its sign-up modal. (No screenshot assertion: the modal is
    // Clerk's hosted UI, which Clerk can change at any time — the app-side
    // contract is that the sign-in prompt opens.)
    await signInModal.waitForVisible(15_000)
  })
})