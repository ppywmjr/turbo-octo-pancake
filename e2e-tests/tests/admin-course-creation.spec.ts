import { test, expect, REAL_BACKEND } from '../fixtures'
import { AdminPage } from '../pages/admin-page'
import { E2E_CREATED_COURSE_NAME } from '../test-data'

/**
 * Admin course-creation journeys (project-planning/unlisted-courses/
 * E2E_TEST_PLAN.md, C1–C3).
 *
 * Real-backend mode ONLY: the journeys create real courses, and only
 * reset-state.mjs knows how to delete them between tests (the mock's
 * /__reset clears per-session state, not created courses) — see the plan's
 * "Why real-backend only".
 */

const CREATED_DESCRIPTION = 'Created by the e2e creation journey.'

test.describe('Admin course creation (real backend)', () => {
  test.skip(
    !REAL_BACKEND,
    'creation journeys require the real backend — reset-state.mjs deletes the created course between tests',
  )

  test('C1 creates a course as a draft and lands on its video-enabled page', async ({
    signedInPage,
  }) => {
    const admin = new AdminPage(signedInPage)
    await admin.gotoCourses()
    await admin.openCreateForm()

    // A draft cannot be unlisted: the switch is disabled with a hint, and the
    // video manager is still the disabled placeholder (no real toolbar).
    await expect(admin.unlistedCheckbox()).toBeDisabled()
    await expect(admin.unlistedHint()).toBeVisible()
    await expect(admin.addNewButton()).toHaveCount(0)

    // The sort order field explains what it does on the create form too.
    await expect(admin.sortOrderHint()).toBeVisible()

    await admin.titleInput().fill(E2E_CREATED_COURSE_NAME)
    await admin.detailsDescriptionInput().fill(CREATED_DESCRIPTION)
    await admin.createCourseButton().click()

    // Success lands on the full course page — the real video manager takes
    // over from the placeholder.
    await expect(signedInPage).toHaveURL(/\/admin\/courses\/[0-9a-f-]+$/)
    await expect(admin.courseDetailsSection()).toBeVisible()
    await expect(admin.addNewButton()).toBeVisible()

    // …and the course is listed in /admin as a draft.
    await admin.gotoCourses()
    await expect(admin.courseRow(E2E_CREATED_COURSE_NAME)).toContainText('0 videos')
    await expect(admin.courseRowBadge(E2E_CREATED_COURSE_NAME, 'Draft')).toBeVisible()
  })

  test('C2 edits the created course and the edits persist', async ({ signedInPage }) => {
    // Create first (same flow as C1), then edit via the details form.
    const admin = new AdminPage(signedInPage)
    await admin.gotoCourses()
    await admin.openCreateForm()
    await admin.titleInput().fill(E2E_CREATED_COURSE_NAME)
    await admin.createCourseButton().click()
    await expect(signedInPage).toHaveURL(/\/admin\/courses\/[0-9a-f-]+$/)

    // The renamed title keeps the marker prefix so reset-state.mjs still
    // recognises it as a journey-created course.
    const renamed = `${E2E_CREATED_COURSE_NAME} — renamed`
    const edited = `${CREATED_DESCRIPTION} (edited)`
    await admin.titleInput().fill(renamed)
    await admin.detailsDescriptionInput().fill(edited)
    await admin.saveDetails()

    await signedInPage.reload()
    await expect(admin.titleInput()).toHaveValue(renamed)
    await expect(admin.detailsDescriptionInput()).toHaveValue(edited)

    // The sort order edit persists too.
    await admin.sortOrderInput().fill('3')
    await admin.saveDetails()
    await signedInPage.reload()
    await expect(admin.sortOrderInput()).toHaveValue('3')

    await admin.gotoCourses()
    await expect(admin.courseRow(renamed)).toBeVisible()
  })

  test('C3 creates a published unlisted course that stays out of the catalogue', async ({
    signedInPage,
  }) => {
    const admin = new AdminPage(signedInPage)
    await admin.gotoCourses()
    await admin.openCreateForm()
    await admin.titleInput().fill(E2E_CREATED_COURSE_NAME)

    // Publishing enables the Unlisted switch (D6/D8).
    await admin.publishedCheckbox().click()
    await expect(admin.unlistedCheckbox()).toBeEnabled()
    await admin.unlistedCheckbox().click()
    await expect(admin.unlistedCheckbox()).toBeChecked()

    await admin.createCourseButton().click()
    await expect(signedInPage).toHaveURL(/\/admin\/courses\/[0-9a-f-]+$/)

    // The admin list badges it Unlisted — and not Draft.
    await admin.gotoCourses()
    await expect(admin.courseRowBadge(E2E_CREATED_COURSE_NAME, 'Unlisted')).toBeVisible()
    await expect(admin.courseRowBadge(E2E_CREATED_COURSE_NAME, 'Draft')).toHaveCount(0)

    // It stays out of the signed-in home catalogue.
    await signedInPage.goto('/')
    await expect(signedInPage.getByText(E2E_CREATED_COURSE_NAME)).toHaveCount(0)

    // The direct link the course page offers opens the public course page.
    await admin.gotoCourses()
    await admin.editCourseLink(E2E_CREATED_COURSE_NAME).click()
    await expect(admin.courseDetailsSection()).toBeVisible()
    const link = await admin.directLinkInput().inputValue()
    expect(link).toMatch(/^\/courses\/[0-9a-f-]+$/)
    await signedInPage.goto(link)
    await expect(
      signedInPage.getByRole('heading', { name: E2E_CREATED_COURSE_NAME }),
    ).toBeVisible()
  })
})