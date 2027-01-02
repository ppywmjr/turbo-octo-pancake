import { test, expect } from '../fixtures'
import type { Page } from '@playwright/test'
import { AdminPage } from '../pages/admin-page'
import {
  COURSE_NAME,
  COURSE_DESCRIPTION,
  WATCHED_VIDEO_TITLE,
  ADMIN_DRAFT_COURSE_NAME,
  ADMIN_COURSE_VIDEO_TITLES,
} from '../test-data'

/**
 * Admin course-details + per-video-edit journeys
 * (project-planning/admin-course-details/PLAN.md).
 *
 * Runs against BOTH backends like admin-video-management.spec.ts: the mock
 * server (pnpm e2e) and the real one (pnpm e2e:real). The real backend's
 * per-test reset restores video membership/order but NOT course fields or
 * video titles, so every journey restores the values it changed before
 * finishing — in both modes.
 */

const RENAMED_VIDEO_TITLE = 'Flutter Basics — Getting Started (e2e rename)'

/** Navigate to the Flutters course's admin page. */
async function openCourseAdmin(page: Page): Promise<AdminPage> {
  const admin = new AdminPage(page)
  await admin.gotoCourses()
  await admin.openCourse(COURSE_NAME)
  await expect(admin.videoList()).toBeVisible()
  return admin
}

test('edits course details and persists them on Save', async ({ signedInPage }) => {
  const admin = await openCourseAdmin(signedInPage)

  // The seeded description is shown in the form.
  await expect(admin.detailsDescriptionInput()).toHaveValue(COURSE_DESCRIPTION)

  const edited = `${COURSE_DESCRIPTION} (edited by e2e)`
  await admin.detailsDescriptionInput().fill(edited)
  await admin.saveDetails()

  await signedInPage.reload()
  await expect(admin.detailsDescriptionInput()).toHaveValue(edited)

  // Restore the seed value (the real-backend reset does not restore fields).
  await admin.detailsDescriptionInput().fill(COURSE_DESCRIPTION)
  await admin.saveDetails()
})

test('publishing a draft course goes through the confirm step', async ({ signedInPage }) => {
  const admin = new AdminPage(signedInPage)
  await admin.gotoCourses()
  // Navigate directly (not openCourse — that waits for the video list, and
  // the draft fixture may have no videos).
  await admin.manageVideosLink(ADMIN_DRAFT_COURSE_NAME).click()
  await expect(admin.courseDetailsSection()).toBeVisible()

  await expect(admin.publishedCheckbox()).not.toBeChecked()

  // Ticking the box does NOT publish yet — the confirm panel appears.
  await admin.publishedCheckbox().click()
  const dialog = admin.publishConfirmDialog()
  await expect(dialog).toBeVisible()
  await expect(admin.publishedCheckbox()).not.toBeChecked()

  // Cancel leaves the course unpublished.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(admin.publishedCheckbox()).not.toBeChecked()
  await expect(admin.detailsSaveButton()).toHaveText('Saved')

  // Confirm publishes into the draft; Save persists it.
  await admin.publishedCheckbox().click()
  await dialog.getByRole('button', { name: 'Publish' }).click()
  await expect(admin.publishedCheckbox()).toBeChecked()
  await admin.saveDetails()

  await signedInPage.reload()
  await expect(admin.publishedCheckbox()).toBeChecked()

  // Restore: unpublishing needs no confirmation (and keeps the Draft badge
  // fixture intact for the other admin journeys).
  await admin.publishedCheckbox().click()
  await expect(admin.publishedCheckbox()).not.toBeChecked()
  await admin.saveDetails()
})

test('edits an existing video via the row Edit button', async ({ signedInPage }) => {
  const admin = await openCourseAdmin(signedInPage)

  // Draft-local: the modal edits the row, nothing is written yet.
  await admin.renameVideoInDraft(WATCHED_VIDEO_TITLE, RENAMED_VIDEO_TITLE)
  await expect(admin.videoRow(RENAMED_VIDEO_TITLE)).toBeVisible()
  await expect(admin.unsavedChanges()).toBeVisible()

  await admin.save()
  await signedInPage.reload()
  await expect
    .poll(() => admin.videoTitles())
    .toEqual([
      RENAMED_VIDEO_TITLE,
      ADMIN_COURSE_VIDEO_TITLES[1],
      ADMIN_COURSE_VIDEO_TITLES[2],
    ])

  // Restore the seeded title.
  await admin.renameVideoInDraft(RENAMED_VIDEO_TITLE, WATCHED_VIDEO_TITLE)
  await admin.save()
  await signedInPage.reload()
  await expect
    .poll(() => admin.videoTitles())
    .toEqual([...ADMIN_COURSE_VIDEO_TITLES])
})