import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { VideoPlayerPage } from '../pages/video-player-page'
import { stubYouTube } from '../youtube-stub'
import {
  ACTIVATION_CODE,
  COURSE_NAME,
  IN_PROGRESS_VIDEO_TITLE,
  UNTOUCHED_VIDEO_TITLE,
  WATCHED_VIDEO_TITLE,
  courseIdFromHref,
} from '../test-data'

/**
 * User Journey 3 — Browse Courses & Watch Videos (Signed In)
 *
 * A signed-in user with an active course sees it under "My Courses" on the
 * home page, opens the course to view its "Videos" grid (each card with a
 * status badge), and watches one on YouTube — with progress reported to the
 * server while playing.
 *
 * Spec: wireframe/user-journeys/browse-courses-and-watch-videos.html
 *
 * The journey starts from the "signed in, with courses" state, so the test
 * first enrolls in the course (the activation flow) to reach that state.
 *
 * Runs against either backend (see playwright.config.ts). Both seed the same
 * videos for the course (see e2e-tests/test-data.ts):
 *   - "Flutter Basics — Getting Started"     watched, 0s watched
 *   - "Flutter Basics — Widgets & Layouts"   in progress, 81s watched
 *   - "Flutter Basics — State Management"    untouched, 0s watched
 * Course/video ids are backend-specific (slugs vs UUIDs), so they are derived
 * from the DOM rather than hardcoded.
 *
 * NOTE on state isolation: the mock keeps video progress per Clerk session
 * (each test gets a fresh session); the real backend keys progress per Clerk
 * user, and the fixtures reset the user's seeded progress before every test
 * (real mode runs serially). Either way this test's playback of the untouched
 * video never leaks into other tests, and the badges asserted below (for
 * videos no test plays) stay at their seeded values.
 *
 * NOTE on playback: the progress-tracking assertion depends on the YouTube
 * player actually playing (progress is only reported while in the PLAYING
 * state), so it needs network access to YouTube, like the other e2e journeys.
 */

test.describe('User Journey 3 — Browse Courses & Watch Videos (Signed In)', () => {
  test('opens a course from My Courses, views its videos, and watches one with progress tracking', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)
    const player = new VideoPlayerPage(page)

    // Deterministic player: this journey asserts playback-driven progress
    // reporting, which shouldn't depend on the real YouTube CDN or autoplay
    // policy (see youtube-stub.ts).
    await stubYouTube(page)

    // ── Setup: enroll in the course (reaches the "with courses" state) ─────
    // Load the signed-in home first (no courses yet), then open the course and
    // activate it — the same flow as the activate-a-course journey. The course
    // id is backend-specific (slug vs UUID) — derive it from the card's href.
    await home.goto()
    await expect(home.browseCoursesHeading).toBeVisible()

    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )

    await home.courseCard(COURSE_NAME).click()
    await page.waitForURL(`**/courses/${courseId}`)
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(ACTIVATION_CODE)
    await expect(courseDetail.videosHeading).toBeVisible()

    // ── Stage 1: Home — Signed In, With Courses ────────────────────────────
    await home.goto()

    // "My Courses" shows the enrolled course; its card links to the detail page.
    await expect(home.myCoursesHeading).toBeVisible()
    const myCard = home.courseCard(COURSE_NAME)
    await expect(myCard).toBeVisible()
    await expect(myCard).toHaveAttribute('href', `/courses/${courseId}`)

    // ── Stage 2: Course Detail — Videos Grid ──────────────────────────────
    await myCard.click()
    await page.waitForURL(`**/courses/${courseId}`)

    await expect(courseDetail.courseTitle(COURSE_NAME)).toBeVisible()
    await expect(courseDetail.videosHeading).toBeVisible()

    // All three video cards are present and link to their player pages. The
    // video ids are backend-specific — derive each from its card's href.
    const watchedVideoId = await courseDetail.videoIdByTitle(WATCHED_VIDEO_TITLE)
    const inProgressVideoId = await courseDetail.videoIdByTitle(IN_PROGRESS_VIDEO_TITLE)
    const watchVideoId = await courseDetail.videoIdByTitle(UNTOUCHED_VIDEO_TITLE)
    await expect(courseDetail.videoCard(courseId, watchedVideoId)).toBeVisible()
    await expect(courseDetail.videoCard(courseId, inProgressVideoId)).toBeVisible()
    await expect(courseDetail.videoCard(courseId, watchVideoId)).toBeVisible()

    // Status badges: "Watched" for the finished lesson, "In Progress" for the
    // partially-watched one. (Only asserted for videos no test mutates.)
    await expect(courseDetail.videoCardBadge(courseId, watchedVideoId, 'Watched')).toBeVisible()
    await expect(courseDetail.videoCardBadge(courseId, inProgressVideoId, 'In Progress')).toBeVisible()

    // ── Stage 3: Video Player + progress tracking ──────────────────────────
    await courseDetail.openVideo(courseId, watchVideoId)
    await page.waitForURL(`**/courses/${courseId}/videos/${watchVideoId}`)

    await expect(player.backToCourseLink).toBeVisible()
    await expect(player.heading(COURSE_NAME, UNTOUCHED_VIDEO_TITLE)).toBeVisible()
    await expect(player.seekBar).toBeVisible()

    // Prev/next navigation: this is the course's LAST video, so only
    // "Previous video" is offered — pointing at the in-progress lesson.
    await expect(player.prevVideoLink()).toBeVisible()
    await expect(player.prevVideoLink()).toHaveAttribute(
      'href',
      `/courses/${courseId}/videos/${inProgressVideoId}`,
    )
    await expect(player.nextVideoLink()).toHaveCount(0)

    // The player loads and positions (an untouched video starts at the top;
    // formatTime() zero-pads, so 1s renders as "00:01").
    await player.waitForPlayerAt('00:01', 30_000)

    // The player auto-starts as soon as it is ready (YoutubePlayer's onReady
    // calls playVideo), but the browser may block autoplay without a user
    // gesture — so handle either state: click Play only if the button still
    // shows "Play" (otherwise the player is already playing and the button
    // reads "Pause"). While playing, the client reports progress to the server
    // (POST /api/courses/[id]/videos/[videoId]/progress) every 5 seconds.
    const progressRequest = page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        req.url().includes(`/api/courses/${courseId}/videos/${watchVideoId}/progress`),
      { timeout: 30_000 },
    )
    const play = player.playButton()
    await play.or(player.pauseButton()).waitFor({ state: 'visible', timeout: 20_000 })
    if (await play.isVisible()) await play.click()

    const request = await progressRequest
    const body = request.postDataJSON()
    expect(body.progressSecs).toBeGreaterThan(0)
  })
})