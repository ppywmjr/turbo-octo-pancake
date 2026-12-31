import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect, REAL_BACKEND } from '../fixtures'
import { CourseDetailPage } from '../pages/course-detail-page'
import { VideoPlayerPage } from '../pages/video-player-page'
import {
  DRIP_COURSE_NAME,
  DRIP_LESSON_TITLES,
  DRIP_PRICE,
  unlockDateLabel,
} from '../test-data'

/**
 * End-to-end journeys for the daily drip-release feature.
 *
 * Real-backend mode only (`pnpm e2e:real`): the mock server has no drip
 * support, and the journeys need per-test cohort dates that only the real
 * backend's scheduling code can produce.
 *
 * The drip dataset is created per test by reimagined-garbanzo's
 * scripts/e2e/drip-setup.ts (fixed ids; London-midnight cohort dates relative
 * to the run day, computed with the backend's own videoRelease helpers) and
 * removed by reset-state.mjs before every test — the shared seed, the other
 * journeys' catalogues and the VRT baselines are untouched.
 *
 * Scenarios covered:
 *  - in-progress cohort (early buyer, mid-course): released lessons playable,
 *    the next one locked with its exact unlock date, the teaser always
 *    playable, and direct navigation to the unreleased lesson refused
 *    server-side (403 → failure state, no player),
 *  - starting-soon cohort (early buyer, pre-start): nothing released, every
 *    lesson locked with its release date,
 *  - finished cohort: everything unlocked (clamped at the video count),
 *  - signed-out visitor: locked syllabus with no unlock dates leaked, and the
 *    early-cohort plan's price (plans/current window selection).
 */

const BACKEND_DIR = process.env.E2E_BACKEND_DIR ?? '../reimagined-garbanzo'

type DripRuntime = {
  scenario: string
  courseId: string
  videoIds: { lesson1: string; lesson2: string; lesson3: string; teaser: string }
  cohortStartDate: string
  unlockDates: string[]
}

/**
 * Runs the backend's drip-setup script for `scenario` and returns the ids +
 * dates it wrote, so assertions never hardcode backend-specific values.
 */
function setupDrip(scenario: 'starting-soon' | 'in-progress' | 'finished'): DripRuntime {
  try {
    execFileSync(
      'npx',
      ['tsx', join(BACKEND_DIR, 'scripts', 'e2e', 'drip-setup.ts'), `--scenario=${scenario}`],
      { cwd: BACKEND_DIR, stdio: 'pipe' },
    )
  } catch (err) {
    const stderr = (err as { stderr?: Buffer }).stderr?.toString('utf8') ?? String(err)
    throw new Error(`drip-setup failed for scenario "${scenario}":\n${stderr}`)
  }
  return JSON.parse(
    readFileSync(join(BACKEND_DIR, '.e2e-drip-runtime.json'), 'utf8'),
  ) as DripRuntime
}

test.describe('Drip course release (real backend)', () => {
  test.skip(
    !REAL_BACKEND,
    'drip journeys require the real backend — the mock server has no drip support',
  )

  test('enrolled member sees released lessons, a dated lock on the next one, and the playable teaser', async ({
    signedInPage,
  }) => {
    const runtime = setupDrip('in-progress')
    const page = signedInPage
    const courseDetail = new CourseDetailPage(page)

    await courseDetail.goto(runtime.courseId)
    await expect(courseDetail.courseTitle(DRIP_COURSE_NAME)).toBeVisible()
    await expect(courseDetail.videosHeading).toBeVisible()

    // Lessons 1-2 are released → playable cards linking to the player.
    await expect(
      courseDetail.videoCard(runtime.courseId, runtime.videoIds.lesson1),
    ).toBeVisible()
    await expect(
      courseDetail.videoCard(runtime.courseId, runtime.videoIds.lesson2),
    ).toBeVisible()

    // Lesson 3 releases tomorrow → locked card carrying its unlock date, and
    // no link anywhere to its player page.
    const lockedLesson3 = courseDetail.lockedVideoCard(DRIP_LESSON_TITLES[2])
    await expect(lockedLesson3).toBeVisible()
    await expect(lockedLesson3).toContainText(
      `Unlocks ${unlockDateLabel(runtime.unlockDates[2])}`,
    )
    await expect(
      page.locator(`a[href*="/videos/${runtime.videoIds.lesson3}"]`),
    ).toHaveCount(0)

    // The teaser is the free sample — playable even mid-drip.
    await expect(
      courseDetail.videoCard(runtime.courseId, runtime.videoIds.teaser),
    ).toBeVisible()

    // A released lesson opens the player.
    await courseDetail.openVideo(runtime.courseId, runtime.videoIds.lesson1)
    const player = new VideoPlayerPage(page)
    await expect(
      player.heading(DRIP_COURSE_NAME, DRIP_LESSON_TITLES[0]),
    ).toBeVisible()
    await expect(player.backToCourseLink).toBeVisible()

    // Direct navigation to the unreleased lesson is refused server-side (403):
    // no player, just the failure state with a way back to the course.
    await page.goto(`/courses/${runtime.courseId}/videos/${runtime.videoIds.lesson3}`)
    await expect(
      page.getByText('Failed to load video. Please try again later.'),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to course' })).toBeVisible()
  })

  test('early buyer sees nothing released before the cohort starts, each lesson dated', async ({
    signedInPage,
  }) => {
    const runtime = setupDrip('starting-soon')
    const page = signedInPage
    const courseDetail = new CourseDetailPage(page)
    const lessonIds = [
      runtime.videoIds.lesson1,
      runtime.videoIds.lesson2,
      runtime.videoIds.lesson3,
    ]

    await courseDetail.goto(runtime.courseId)
    await expect(courseDetail.videosHeading).toBeVisible()

    // Every lesson is locked, showing its release date (cohort day 1, 2, 3 —
    // one video per London day from the cohort start).
    for (let i = 0; i < DRIP_LESSON_TITLES.length; i++) {
      await expect(
        courseDetail.lockedVideoCard(DRIP_LESSON_TITLES[i]),
      ).toContainText(`Unlocks ${unlockDateLabel(runtime.unlockDates[i])}`)
      await expect(page.locator(`a[href*="/videos/${lessonIds[i]}"]`)).toHaveCount(0)
    }

    // The teaser remains the free sample.
    await expect(
      courseDetail.videoCard(runtime.courseId, runtime.videoIds.teaser),
    ).toBeVisible()
  })

  test('after the cohort finishes every lesson is unlocked', async ({ signedInPage }) => {
    const runtime = setupDrip('finished')
    const page = signedInPage
    const courseDetail = new CourseDetailPage(page)

    await courseDetail.goto(runtime.courseId)
    await expect(courseDetail.videosHeading).toBeVisible()

    for (const videoId of [
      runtime.videoIds.lesson1,
      runtime.videoIds.lesson2,
      runtime.videoIds.lesson3,
      runtime.videoIds.teaser,
    ]) {
      await expect(courseDetail.videoCard(runtime.courseId, videoId)).toBeVisible()
    }
    await expect(page.getByText(/Unlocks /)).toHaveCount(0)
  })

  test('signed-out visitor sees the locked syllabus, no unlock dates, and the current plan price', async ({
    page,
  }) => {
    // Pre-accept cookies so the consent modal doesn't block the journey
    // (signedInPage's fixture does this for signed-in tests; this one uses a
    // plain page).
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent_given', 'true')
    })

    const runtime = setupDrip('in-progress')
    const courseDetail = new CourseDetailPage(page)

    await courseDetail.goto(runtime.courseId)
    await expect(courseDetail.courseTitle(DRIP_COURSE_NAME)).toBeVisible()
    await expect(courseDetail.syllabusHeading).toBeVisible()

    // The early-cohort plan is the one currently on sale (its cohort window
    // is open) — its price is what the page shows.
    await expect(courseDetail.price(DRIP_PRICE)).toBeVisible()

    // Lessons are locked preview cards; unlock dates are not leaked to
    // non-enrolled viewers.
    for (const title of DRIP_LESSON_TITLES) {
      await expect(courseDetail.lockedVideoCard(title)).toBeVisible()
    }
    await expect(page.getByText(/Unlocks /)).toHaveCount(0)
    // (The teaser is not asserted here: the not-enrolled view plays it in the
    // course banner instead of listing it — the enrolled journeys cover the
    // teaser's drip exemption as a grid card.)
  })
})