import { test, expect } from '../fixtures'
import type { Locator, Page } from '@playwright/test'
import { AdminPage } from '../pages/admin-page'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import {
  COURSE_NAME,
  COURSE_DESCRIPTION,
  FREE_PLAN_NAME,
  WATCHED_VIDEO_TITLE,
  ADMIN_DRAFT_COURSE_NAME,
  ADMIN_COURSE_VIDEO_TITLES,
} from '../test-data'

/**
 * Admin course-details + per-video-edit journeys
 * (project-planning/admin-course-details/PLAN.md).
 *
 * Runs against BOTH backends like admin-video-management.spec.ts: the mock
 * server (pnpm e2e) and the real one (pnpm e2e:real).
 *
 * Course-field changes (description, sort order, published flag) need no
 * manual restore: both backends reset course fields between tests (the mock's
 * /__reset restores its global catalogue; the real backend's reset-state.mjs
 * applies its courseFieldsBaseline). Video TITLES are still restored by hand —
 * neither reset covers them.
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

/**
 * Reload the current admin page until `ready` is visible on it.
 *
 * Clerk's session-sync handshake can race a plain reload (seen on WebKit
 * Mobile): the handshake's redirect chain lands the page on the home page
 * instead of reloading the admin URL, so a bare reload + assertion can poll
 * the wrong page forever. Navigate back to the captured admin URL and retry
 * until the page is genuinely back.
 */
async function reloadAdminUntil(page: Page, ready: Locator): Promise<void> {
  const url = page.url()
  await expect(async () => {
    if (!page.url().startsWith(url)) {
      await page.goto(url)
    } else {
      await page.reload()
    }
    await expect(ready).toBeVisible({ timeout: 10_000 })
  }).toPass({ timeout: 45_000 })
}

test('edits course details and persists them on Save', async ({ signedInPage }) => {
  const admin = await openCourseAdmin(signedInPage)

  // The seeded description is shown in the form.
  await expect(admin.detailsDescriptionInput()).toHaveValue(COURSE_DESCRIPTION)

  const edited = `${COURSE_DESCRIPTION} (edited by e2e)`
  await admin.detailsDescriptionInput().fill(edited)
  await admin.saveDetails()

  await reloadAdminUntil(signedInPage, admin.courseDetailsSection())
  await expect(admin.detailsDescriptionInput()).toHaveValue(edited)

  // No manual restore: both backends reset course fields between tests (the
  // mock's /__reset restores its global catalogue; the real backend's
  // reset-state.mjs applies its courseFieldsBaseline).
})

test('edits the course sort order (with its hint) and reorders the catalogue', async ({
  signedInPage,
}) => {
  const admin = await openCourseAdmin(signedInPage)
  const home = new HomeSignedInPage(signedInPage)

  // Save fires router.refresh() after the notice appears; on slow devices that
  // refresh can still be in flight when the next navigation starts, so the
  // home visit retries until it lands.
  const gotoBrowseHome = async (): Promise<void> => {
    await expect(async () => {
      await home.goto()
      await expect(home.browseCoursesHeading).toBeVisible()
    }).toPass({ timeout: 20_000 })
  }

  // The field carries an explanatory hint.
  await expect(admin.sortOrderHint()).toBeVisible()

  // Seeded catalogue order (signed-in browse grid, no enrolments yet):
  // Flutters (sortOrder 0) before the free course (sortOrder 1).
  await gotoBrowseHome()
  await expect
    .poll(() => home.courseCardOrder(), { timeout: 15_000 })
    .toEqual([COURSE_NAME, FREE_PLAN_NAME])

  // Raise the Flutters course above the free course in the catalogue. No
  // manual restore: both backends reset course fields between tests (the
  // mock's /__reset restores its global catalogue; the real backend's
  // reset-state.mjs applies its courseFieldsBaseline), so a mid-test failure
  // can't poison later journeys' catalogue order.
  await admin.gotoCourses()
  await admin.openCourse(COURSE_NAME)
  await admin.sortOrderInput().fill('2')
  await admin.saveDetails()

  await gotoBrowseHome()
  await expect
    .poll(() => home.courseCardOrder(), { timeout: 15_000 })
    .toEqual([FREE_PLAN_NAME, COURSE_NAME])
})

test('publishing a draft course goes through the confirm step', async ({ signedInPage }) => {
  const admin = new AdminPage(signedInPage)
  await admin.gotoCourses()
  // Navigate directly (not openCourse — that waits for the video list, and
  // the draft fixture may have no videos).
  await admin.editCourseLink(ADMIN_DRAFT_COURSE_NAME).click()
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

  await reloadAdminUntil(signedInPage, admin.courseDetailsSection())
  await expect(admin.publishedCheckbox()).toBeChecked()

  // No manual restore: both backends reset course fields between tests, so
  // the Draft-badge fixture stays intact for the other admin journeys.
})

test('edits an existing video via the row Edit button', async ({ signedInPage }) => {
  const admin = await openCourseAdmin(signedInPage)

  // Draft-local: the modal edits the row, nothing is written yet.
  await admin.renameVideoInDraft(WATCHED_VIDEO_TITLE, RENAMED_VIDEO_TITLE)
  await expect(admin.videoRow(RENAMED_VIDEO_TITLE)).toBeVisible()
  await expect(admin.unsavedChanges()).toBeVisible()

  await admin.save()
  await reloadAdminUntil(signedInPage, admin.videoList())
  await expect
    .poll(() => admin.videoTitles(), { timeout: 15_000 })
    .toEqual([
      RENAMED_VIDEO_TITLE,
      ADMIN_COURSE_VIDEO_TITLES[1],
      ADMIN_COURSE_VIDEO_TITLES[2],
    ])

  // Restore the seeded title (video titles are not covered by either
  // backend's per-test reset).
  await admin.renameVideoInDraft(RENAMED_VIDEO_TITLE, WATCHED_VIDEO_TITLE)
  await admin.save()
  await reloadAdminUntil(signedInPage, admin.videoList())
  await expect
    .poll(() => admin.videoTitles(), { timeout: 15_000 })
    .toEqual([...ADMIN_COURSE_VIDEO_TITLES])
})