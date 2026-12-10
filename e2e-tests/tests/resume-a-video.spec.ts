import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { CourseVideosPage } from '../pages/course-videos-page'
import { VideoPlayerPage } from '../pages/video-player-page'

/**
 * User Journey 5 — Resume a Video (Signed In)
 *
 * A signed-in user opens a video they previously started and the player loads
 * at the last watched position (the progress bar and time readout reflect the
 * saved progress), ready to continue from there.
 *
 * Spec: wireframe/user-journeys/resume-a-video.html
 *
 * The journey starts from the "signed in, with courses" state, so the test
 * first enrolls in the course (the activation flow) to reach that state.
 *
 * Seeded mock data (mock-server/data.ts): vid-2 "Flutter Basics — Widgets &
 * Layouts" has `progressSecs: 81` (1:21) and `watched: false`, so the player
 * should resume at 1:21. No test plays vid-2, so its saved progress stays at
 * the seeded 81s and the resume position is deterministic.
 *
 * NOTE on playback: this journey only checks that the player *loads* at the
 * saved position (no playback), so it does not depend on YouTube actually
 * playing — only on the player reporting its restored position once ready.
 */

const COURSE_NAME = 'Flutters Online Training Programme'
const COURSE_ID = 'plan-flutter'
const ACTIVATION_CODE = 'ANY-CODE-WORKS'

const VIDEO_ID = 'vid-2'
const VIDEO_TITLE = 'Flutter Basics — Widgets & Layouts'
// The seeded saved position for vid-2 (mock-server/data.ts).
const SAVED_PROGRESS_SECS = 81
// formatTime() zero-pads the minutes, so 81s renders as "01:21".
const SAVED_PROGRESS_TIME = '01:21'

test.describe('User Journey 5 — Resume a Video (Signed In)', () => {
  test('opens a previously watched video and the player loads at the last position', async ({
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
    await expect(home.myCoursesHeading).toBeVisible()
    const myCard = home.courseCard(COURSE_NAME)
    await expect(myCard).toHaveAttribute('href', `/courses/${COURSE_ID}/videos`)

    // ── Stage 2: Course Videos Page — pick the previously watched video ────
    await myCard.click()
    await page.waitForURL(`**/courses/${COURSE_ID}/videos`)

    await expect(videos.backToHomeLink).toBeVisible()
    await expect(videos.courseTitle(COURSE_NAME)).toBeVisible()

    // The partially-watched video is flagged "In Progress".
    await expect(videos.videoCard(COURSE_ID, VIDEO_ID)).toBeVisible()
    await expect(videos.videoCardBadge(COURSE_ID, VIDEO_ID, 'In Progress')).toBeVisible()

    // ── Stage 3: Player loads at the last position ─────────────────────────
    await videos.openVideo(COURSE_ID, VIDEO_ID)
    await page.waitForURL(`**/courses/${COURSE_ID}/videos/${VIDEO_ID}`)

    await expect(player.backToVideosLink).toBeVisible()
    await expect(player.heading(COURSE_NAME, VIDEO_TITLE)).toBeVisible()

    // The player restores the saved position once ready: the time readout shows
    // 01:21 and the seek bar sits at the saved 81s.
    await player.waitForPlayerAt(SAVED_PROGRESS_TIME, 30_000)
    await expect(player.seekBar).toHaveValue(String(SAVED_PROGRESS_SECS))
  })
})
