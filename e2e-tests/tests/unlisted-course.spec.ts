import { test, expect, REAL_BACKEND } from '../fixtures'
import { AdminPage } from '../pages/admin-page'
import {
  COURSE_NAME,
  E2E_UNLISTED_COURSE_NAME,
  E2E_UNLISTED_COURSE_ID,
} from '../test-data'

/**
 * Unlisted (direct-link-only) course journeys
 * (project-planning/unlisted-courses/E2E_TEST_PLAN.md, U1–U2).
 *
 * Real-backend mode ONLY: the fixture course ("E2E Unlisted Course") is
 * seeded by the real e2e backend (scripts/e2e/start-server.ts) and restored
 * between tests by reset-state.mjs; the mock server has no such fixture.
 */

const UNLISTED_DESCRIPTION = 'Unlisted e2e fixture — direct link only.'

test.describe('Unlisted course — direct link only (real backend)', () => {
  test.skip(
    !REAL_BACKEND,
    'the unlisted fixture course is seeded by the real e2e backend only',
  )

  test('U1 admin relists and re-hides a course; badge and catalogue follow', async ({
    signedInPage,
  }) => {
    const admin = new AdminPage(signedInPage)
    await admin.gotoCourses()
    await expect(admin.courseRowBadge(E2E_UNLISTED_COURSE_NAME, 'Unlisted')).toBeVisible()

    // The fixture is unlisted: the switch is checked, the direct link is
    // offered, and the home catalogue does not show the course.
    await admin.editCourseLink(E2E_UNLISTED_COURSE_NAME).click()
    await expect(admin.courseDetailsSection()).toBeVisible()
    await expect(admin.unlistedCheckbox()).toBeChecked()
    await expect(admin.directLinkInput()).toHaveValue(`/courses/${E2E_UNLISTED_COURSE_ID}`)

    await signedInPage.goto('/')
    await expect(signedInPage.getByText(E2E_UNLISTED_COURSE_NAME)).toHaveCount(0)

    // Relist: unchecking needs no confirm; Save puts it back in the catalogue.
    await admin.gotoCourses()
    await admin.editCourseLink(E2E_UNLISTED_COURSE_NAME).click()
    await expect(admin.courseDetailsSection()).toBeVisible()
    await admin.unlistedCheckbox().uncheck()
    await admin.saveDetails()

    await admin.gotoCourses()
    await expect(admin.courseRowBadge(E2E_UNLISTED_COURSE_NAME, 'Unlisted')).toHaveCount(0)
    await signedInPage.goto('/')
    await expect(signedInPage.getByText(E2E_UNLISTED_COURSE_NAME).first()).toBeVisible()

    // Hide again: clicking requires the inline confirm (the checkbox stays
    // unchecked until confirmed — hence click(), not check()); Cancel keeps it
    // listed, Hide applies it to the draft, Save persists it.
    await admin.gotoCourses()
    await admin.editCourseLink(E2E_UNLISTED_COURSE_NAME).click()
    await admin.unlistedCheckbox().click()
    const dialog = admin.unlistedConfirmDialog()
    await expect(dialog).toBeVisible()
    await expect(admin.unlistedCheckbox()).not.toBeChecked()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(admin.unlistedCheckbox()).not.toBeChecked()

    await admin.unlistedCheckbox().click()
    await dialog.getByRole('button', { name: 'Hide' }).click()
    await expect(admin.unlistedCheckbox()).toBeChecked()
    await admin.saveDetails()

    await signedInPage.goto('/')
    await expect(signedInPage.getByText(E2E_UNLISTED_COURSE_NAME)).toHaveCount(0)
  })

  test('U2 signed-out visitors never see it in the catalogue, but the direct link works', async ({
    page,
  }) => {
    // Sanity: a listed course IS on the public home page…
    await page.goto('/')
    await expect(page.getByText(COURSE_NAME).first()).toBeVisible()
    // …while the unlisted course is in no list.
    await expect(page.getByText(E2E_UNLISTED_COURSE_NAME)).toHaveCount(0)

    // The direct link opens the course page (title + description render).
    await page.goto(`/courses/${E2E_UNLISTED_COURSE_ID}`)
    await expect(
      page.getByRole('heading', { name: E2E_UNLISTED_COURSE_NAME }),
    ).toBeVisible()
    await expect(page.getByText(UNLISTED_DESCRIPTION)).toBeVisible()
  })
})