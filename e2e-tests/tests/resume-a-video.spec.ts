import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { CourseVideosPage } from '../pages/course-videos-page'
import { VideoPlayerPage } from '../pages/video-player-page'
import {
  ACTIVATION_CODE,
  COURSE_NAME,
  IN_PROGRESS_VIDEO_TITLE,
  SAVED_PROGRESS_SECS,
  SAVED_PROGRESS_TIME,
  courseIdFromHref,
} from '../test-data'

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
 * Both backends seed the in-progress video ("Flutter Basics — Widgets &
 * Layouts") with 81s of saved progress (1:21), so the player should resume at
 * 1:21. No test plays that video, so its saved progress stays at the seeded
 * 81s and the resume position is deterministic (the fixtures reset it between
 * tests in real-backend mode — see e2e-tests/fixtures/index.ts).
 *
 * Course/video ids are backend-specific (slugs vs UUIDs), so they are derived
 * from the DOM rather than hardcoded (see e2e-tests/test-data.ts).
 *
 * NOTE on playback: this journey only checks that the player *loads* at the
 * saved position (no playback), so it does not depend on YouTube actually
 * playing — only on the player reporting its restored position once ready.
 */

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
    await expect(courseDetail.continueLink).toBeVisible()

    // ── Stage 1: Home — Signed In, With Courses ────────────────────────────
    await home.goto()
    await expect(home.myCoursesHeading).toBeVisible()
    const myCard = home.courseCard(COURSE_NAME)
    await expect(myCard).toHaveAttribute('href', `/courses/${courseId}/videos`)

    // ── Stage 2: Course Videos Page — pick the previously watched video ────
    await myCard.click()
    await page.waitForURL(`**/courses/${courseId}/videos`)

    await expect(videos.backToHomeLink).toBeVisible()
    await expect(videos.courseTitle(COURSE_NAME)).toBeVisible()

    // The partially-watched video is flagged "In Progress". Its id is
    // backend-specific — derive it from the card's href.
    const videoId = await videos.videoIdByTitle(IN_PROGRESS_VIDEO_TITLE)
    await expect(videos.videoCard(courseId, videoId)).toBeVisible()
    await expect(videos.videoCardBadge(courseId, videoId, 'In Progress')).toBeVisible()

    // ── Stage 3: Player loads at the last position ─────────────────────────
    await videos.openVideo(courseId, videoId)
    await page.waitForURL(`**/courses/${courseId}/videos/${videoId}`)

    await expect(player.backToVideosLink).toBeVisible()
    await expect(player.heading(COURSE_NAME, IN_PROGRESS_VIDEO_TITLE)).toBeVisible()

    // The player restores the saved position once ready: the time readout shows
    // 01:21 and the seek bar sits at the saved 81s.
    await player.waitForPlayerAt(SAVED_PROGRESS_TIME, 30_000)
    await expect(player.seekBar).toHaveValue(String(SAVED_PROGRESS_SECS))
  })
})