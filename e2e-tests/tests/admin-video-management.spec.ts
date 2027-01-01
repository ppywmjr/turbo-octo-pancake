import { test, expect } from '../fixtures'
import type { Page } from '@playwright/test'
import { AdminPage } from '../pages/admin-page'
import {
  COURSE_NAME,
  WATCHED_VIDEO_TITLE,
  IN_PROGRESS_VIDEO_TITLE,
  UNTOUCHED_VIDEO_TITLE,
  ADMIN_LIBRARY_VIDEO_TITLE,
  ADMIN_DRAFT_COURSE_NAME,
  ADMIN_COURSE_VIDEO_TITLES,
} from '../test-data'

/**
 * Admin journeys — the E1–E11 matrix in
 * project-planning/admin-e2e-coverage/PLAN.md.
 *
 * Runs against BOTH backends: the real one (E2E_BACKEND=real — the shared
 * Clerk test user is seeded as a SUPER ADMIN and reset-state.mjs restores the
 * admin baseline between tests) and the mock server (pnpm e2e — the mock's
 * /admin API + GET /me mirror the real contract, its content edits are keyed
 * per Clerk session, and the e2e fixture's /__reset clears them between
 * tests, so parallel journeys never see admin edits).
 *
 * The manager is draft-based, so the save-persistence pattern repeats:
 * mutate locally → assert the draft → Save → reload → assert it stuck.
 */

/** The seeded Flutters-course order (positions 1–3). */
const SEED_ORDER: string[] = [...ADMIN_COURSE_VIDEO_TITLES]

/** First video moved down one place. */
const MOVED_ORDER = [
  IN_PROGRESS_VIDEO_TITLE,
  WATCHED_VIDEO_TITLE,
  UNTOUCHED_VIDEO_TITLE,
]

/** Navigate to the Flutters course's video manager. */
async function openCourseManager(page: Page): Promise<AdminPage> {
  const admin = new AdminPage(page)
  await admin.gotoCourses()
  await admin.openCourse(COURSE_NAME)
  await expect.poll(() => admin.videoTitles()).toEqual(SEED_ORDER)
  return admin
}

test('E1 redirects signed-out visitors away from /admin', async ({ page }) => {
  // A fresh context has no Clerk cookies — the layout gate must bounce the
  // visitor home and render no admin shell.
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/$/)
  await expect(new AdminPage(page).adminNav()).toHaveCount(0)
})

test('E2 lists courses with video counts and the Draft badge', async ({ signedInPage }) => {
  const admin = new AdminPage(signedInPage)
  await admin.gotoCourses()

  await expect(admin.courseRow(COURSE_NAME)).toContainText('3 videos')
  await expect(admin.courseRow(ADMIN_DRAFT_COURSE_NAME)).toContainText('Draft')

  await admin.openCourse(COURSE_NAME)
  await expect(signedInPage).toHaveURL(/\/admin\/courses\/[0-9a-f-]+$/)
})

test('E3 reorders with the buttons; changes stay drafts until Save', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.clickMoveDown(WATCHED_VIDEO_TITLE)
  await expect.poll(() => admin.videoTitles()).toEqual(MOVED_ORDER)
  await expect(admin.unsavedChanges()).toBeVisible()

  // Draft-only: reloading throws the unsaved draft away.
  await signedInPage.reload()
  await expect(admin.videoList()).toBeVisible()
  await expect.poll(() => admin.videoTitles()).toEqual(SEED_ORDER)

  // Now commit it.
  await admin.clickMoveDown(WATCHED_VIDEO_TITLE)
  await admin.save()
  await signedInPage.reload()
  await expect.poll(() => admin.videoTitles()).toEqual(MOVED_ORDER)
})

test('E4 reorders by dragging the row handle', async ({ signedInPage }, testInfo) => {
  // Desktop-first feature (per the admin plan): the dnd-kit pointer drag does
  // not drive reliably under mobile/touch emulation, and mobile users reorder
  // with the up/down buttons instead — those are covered by E3 on every
  // project.
  test.skip(
    testInfo.project.name.startsWith('Mobile'),
    'drag-and-drop reorder is desktop-first; mobile reordering uses the up/down buttons (E3)',
  )

  const admin = await openCourseManager(signedInPage)

  await admin.dragRowDown(WATCHED_VIDEO_TITLE)
  await expect
    .poll(() => admin.videoTitles(), { timeout: 10_000 })
    .toEqual(MOVED_ORDER)

  await admin.save()
  await signedInPage.reload()
  await expect.poll(() => admin.videoTitles()).toEqual(MOVED_ORDER)
})

test('E5 Discard restores the last saved state', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.clickMoveDown(WATCHED_VIDEO_TITLE)
  await expect.poll(() => admin.videoTitles()).toEqual(MOVED_ORDER)

  await admin.discardButton().click()
  await expect.poll(() => admin.videoTitles()).toEqual(SEED_ORDER)
  await expect(admin.unsavedChanges()).toHaveCount(0)
  await expect(admin.saveButton()).toHaveText('Saved')
})

test('E6 adds an existing library video via the modal', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.addExistingButton().click()
  await admin.searchLibrary('Deployment', ADMIN_LIBRARY_VIDEO_TITLE)
  await admin.addResultToDraft(ADMIN_LIBRARY_VIDEO_TITLE)

  // The modal closes and the row is a draft — nothing written yet.
  await expect(admin.videoRow(ADMIN_LIBRARY_VIDEO_TITLE)).toBeVisible()
  await expect(admin.unsavedChanges()).toBeVisible()

  await admin.save()
  await signedInPage.reload()
  await expect.poll(() => admin.videoTitles()).toEqual([
    ...SEED_ORDER,
    ADMIN_LIBRARY_VIDEO_TITLE,
  ])
})

test('E7 creates a new video with a derived YouTube thumbnail', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.addNewButton().click()
  await admin.newVideoTitleInput().fill('E2E Created Video')
  await admin.newVideoUrlInput().fill('https://www.youtube.com/watch?v=e2etest01')

  // The thumbnail is derived from the YouTube id and previewed.
  await expect(admin.thumbnailPreview()).toHaveAttribute('src', /e2etest01/)

  await admin.addToDraftButton().click()
  await expect(admin.videoRow('E2E Created Video')).toBeVisible()
  await expect(admin.rowBadge('E2E Created Video', 'New')).toBeVisible()

  await admin.save()
  await signedInPage.reload()
  await expect.poll(() => admin.videoTitles()).toEqual([
    ...SEED_ORDER,
    'E2E Created Video',
  ])
  // A saved row is a real video — the "New" badge is gone.
  await expect(admin.rowBadge('E2E Created Video', 'New')).toHaveCount(0)
})

test('E8 detaches a video; the library lists it as detached', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.clickDetach(IN_PROGRESS_VIDEO_TITLE)
  await admin.save()
  await signedInPage.reload()
  await expect(admin.videoRow(IN_PROGRESS_VIDEO_TITLE)).toHaveCount(0)

  // The detached video is still in the library…
  await admin.gotoLibrary()
  await expect(admin.libraryRow(IN_PROGRESS_VIDEO_TITLE)).toBeVisible()

  // …and the detached-only filter narrows to videos on no course.
  await admin.detachedCheckbox().check()
  await admin.filterButton().click()
  await expect(signedInPage).toHaveURL(/detached=true/)
  await expect(admin.libraryRow(IN_PROGRESS_VIDEO_TITLE)).toBeVisible()
  await expect(admin.libraryDetachedBadge(IN_PROGRESS_VIDEO_TITLE)).toBeVisible()
  // The seeded library-only video is detached too.
  await expect(admin.libraryRow(ADMIN_LIBRARY_VIDEO_TITLE)).toBeVisible()
})

test('E9 sets and unsets the course teaser', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  await admin.setTeaser(IN_PROGRESS_VIDEO_TITLE).click()
  await expect(admin.rowBadge(IN_PROGRESS_VIDEO_TITLE, 'Teaser')).toBeVisible()

  await admin.save()
  await signedInPage.reload()
  await expect(admin.rowBadge(IN_PROGRESS_VIDEO_TITLE, 'Teaser')).toBeVisible()

  await admin.unsetTeaser(IN_PROGRESS_VIDEO_TITLE).click()
  await admin.save()
  await signedInPage.reload()
  await expect(admin.rowBadge(IN_PROGRESS_VIDEO_TITLE, 'Teaser')).toHaveCount(0)
})

test('E10 blocks saving an empty draft', async ({ signedInPage }) => {
  const admin = await openCourseManager(signedInPage)

  for (const title of SEED_ORDER) {
    await admin.clickDetach(title)
  }

  await expect(admin.saveButton()).toBeDisabled()
  await expect(
    signedInPage.getByText(/A course needs at least one video/),
  ).toBeVisible()
})

test('E11 searches the library and edits a video', async ({ signedInPage }) => {
  // Create the video to edit inside the test — the per-test reset removes
  // videos the seed does not know, so nothing leaks into other journeys.
  const admin = await openCourseManager(signedInPage)
  await admin.addNewButton().click()
  await admin.newVideoTitleInput().fill('E2E Edit Target')
  await admin.newVideoUrlInput().fill('https://www.youtube.com/watch?v=e2eedit01')
  await admin.addToDraftButton().click()
  await admin.save()

  await admin.gotoLibrary()
  await admin.librarySearchInput().fill('E2E')
  await admin.filterButton().click()
  await expect(admin.libraryRow('E2E Edit Target')).toBeVisible()

  await admin.editButton('E2E Edit Target').click()
  await expect(signedInPage.getByRole('dialog')).toBeVisible()
  await signedInPage.getByLabel('Title', { exact: true }).fill('E2E Edited Target')
  await signedInPage.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(signedInPage.getByRole('dialog')).toHaveCount(0)

  // The edit persisted into the list (the library merges the update locally).
  await expect(admin.libraryRow('E2E Edited Target')).toBeVisible()
  await expect(admin.libraryRow('E2E Edit Target')).toHaveCount(0)
})