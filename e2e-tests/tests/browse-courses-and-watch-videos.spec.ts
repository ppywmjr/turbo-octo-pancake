import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { CourseVideosPage } from '../pages/course-videos-page'
import { VideoPlayerPage } from '../pages/video-player-page'

/**
 * User Journey 3 — Browse Courses & Watch Videos (Signed In)
 *
 * A signed-in user with an active course sees it under "My Courses" on the
 * home page, opens the course to view its videos (each with a status badge),
 * and watches one on YouTube — with progress reported to the server while
 * playing.
 *
 * Spec: wireframe/user-journeys/browse-courses-and-watch-videos.html
 *
 * The journey starts from the "signed in, with courses" state, so the test
 * first enrolls in the course (the activation flow) to reach that state.
 *
 * Seeded mock data (mock-server/data.ts) for plan-flutter:
 *   - vid-1  "Flutter Basics — Getting Started"     watched, 0s watched
 *   - vid-2  "Flutter Basics — Widgets & Layouts"   in progress, 81s watched
 *   - vid-3  "Flutter Basics — State Management"    untouched, 0s watched
 *
 * NOTE on shared state: the mock keeps video progress per Clerk session, and
 * each test runs in a fresh browser context (fresh session), so this test's
 * playback of vid-3 never leaks into other tests or device runs. Badges are
 * asserted for vid-1/vid-2, which no test plays, so they stay at the seeded
 * values.
 *
 * NOTE on playback: the progress-tracking assertion depends on the YouTube
 * player actually playing (progress is only reported while in the PLAYING
 * state), so it needs network access to YouTube, like the other e2e journeys.
 */

const COURSE_NAME = 'Flutters Online Training Programme'
const COURSE_ID = 'plan-flutter'
const ACTIVATION_CODE = 'ANY-CODE-WORKS'

const WATCHED_VIDEO_ID = 'vid-1'
const IN_PROGRESS_VIDEO_ID = 'vid-2'
const WATCH_VIDEO_ID = 'vid-3'
const WATCH_VIDEO_TITLE = 'Flutter Basics — State Management'

test.describe('User Journey 3 — Browse Courses & Watch Videos (Signed In)', () => {
  test('opens a course from My Courses, views its videos, and watches one with progress tracking', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)
    const videos = new CourseVideosPage(page)
    const player = new VideoPlayerPage(page)

    // ── Setup: enroll in the course (reaches the "with courses" state) ─────
    // Load the signed-in home first (no courses yet), then open the course and
    // activate it — the same flow as the activate-a-course journey.
    await home.goto()
    await expect(home.browseCoursesHeading).toBeVisible()

    await home.courseCard(COURSE_NAME).click()
    await page.waitForURL(`**/courses/${COURSE_ID}`)
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(ACTIVATION_CODE)
    await expect(courseDetail.continueLink).toBeVisible()

    // ── Stage 1: Home — Signed In, With Courses ────────────────────────────
    await home.goto()

    // "My Courses" shows the enrolled course; its card links to the videos.
    await expect(home.myCoursesHeading).toBeVisible()
    const myCard = home.courseCard(COURSE_NAME)
    await expect(myCard).toBeVisible()
    await expect(myCard).toHaveAttribute('href', `/courses/${COURSE_ID}/videos`)

    // ── Stage 2: Course Videos Page ────────────────────────────────────────
    await myCard.click()
    await page.waitForURL(`**/courses/${COURSE_ID}/videos`)

    await expect(videos.backToHomeLink).toBeVisible()
    await expect(videos.courseTitle(COURSE_NAME)).toBeVisible()

    // All three video cards are present and link to their player pages.
    await expect(videos.videoCard(COURSE_ID, WATCHED_VIDEO_ID)).toBeVisible()
    await expect(videos.videoCard(COURSE_ID, IN_PROGRESS_VIDEO_ID)).toBeVisible()
    await expect(videos.videoCard(COURSE_ID, WATCH_VIDEO_ID)).toBeVisible()

    // Status badges: "Watched" for the finished lesson, "In Progress" for the
    // partially-watched one. (Only asserted for videos no test mutates.)
    await expect(videos.videoCardBadge(COURSE_ID, WATCHED_VIDEO_ID, 'Watched')).toBeVisible()
    await expect(videos.videoCardBadge(COURSE_ID, IN_PROGRESS_VIDEO_ID, 'In Progress')).toBeVisible()

    // ── Stage 3: Video Player + progress tracking ──────────────────────────
    await videos.openVideo(COURSE_ID, WATCH_VIDEO_ID)
    await page.waitForURL(`**/courses/${COURSE_ID}/videos/${WATCH_VIDEO_ID}`)

    await expect(player.backToVideosLink).toBeVisible()
    await expect(player.heading(COURSE_NAME, WATCH_VIDEO_TITLE)).toBeVisible()
    await expect(player.seekBar).toBeVisible()

    // The player loads and positions (an untouched video starts at the top;
    // formatTime() zero-pads, so 1s renders as "00:01").
    await player.waitForPlayerAt('00:01', 30_000)

    // Start playback; while playing the client reports progress to the server
    // (POST /api/courses/[id]/videos/[videoId]/progress) every 5 seconds.
    const progressRequest = page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        req.url().includes(`/api/courses/${COURSE_ID}/videos/${WATCH_VIDEO_ID}/progress`),
      { timeout: 20_000 },
    )
    await player.playButton().click()

    const request = await progressRequest
    const body = request.postDataJSON()
    expect(body.progressSecs).toBeGreaterThan(0)
  })
})
