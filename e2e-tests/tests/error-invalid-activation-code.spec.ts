import { test, expect } from '../fixtures'
import { HomeSignedInPage } from '../pages/home-signed-in-page'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'
import { ACTIVATION_CODE, COURSE_NAME, INVALID_CODE, courseIdFromHref } from '../test-data'

/**
 * User Journey 4 — Error: Invalid Activation Code (Signed In)
 *
 * A signed-in user opens a course's detail page, enters a wrong activation
 * code, and sees the error shown inline in the modal. They can then correct
 * the code and retry (which succeeds), or cancel to close the modal without
 * activating anything.
 *
 * Spec: wireframe/user-journeys/error-invalid-activation-code.html
 *
 * The flow is: client → BFF (POST /api/me/subscriptions) → subscription-
 * management (POST /me/subscriptions). The backend rejects an unknown code
 * with a 400; the BFF forwards the status and the backend's message, and the
 * modal keeps the user on the same screen with the error shown inline.
 *
 * Both backends reject INVALID_CODE (unknown code → 400): the mock rejects any
 * code starting with "INVALID" (mirroring the real backend), and the real
 * backend's e2e seed simply doesn't know the code. ACTIVATION_CODE succeeds —
 * the mock accepts any non-INVALID code, and it is seeded as a real code in
 * the e2e DB (see e2e-tests/test-data.ts).
 *
 * Sign-in uses Clerk "Test mode" (see e2e-tests/fixtures/index.ts). The course
 * id is backend-specific (slug vs UUID), so it is derived from the home page's
 * catalog card href.
 */

const INVALID_CODE_ERROR =
  'The activation code you entered is incorrect. Please check and try again.'

test.describe('User Journey 4 — Error: Invalid Activation Code (Signed In)', () => {
  test('shows an inline error for an invalid code and succeeds on retry', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)

    // Derive the backend-specific course id from the catalog card.
    await home.goto()
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )

    // ── Stage 1: Course detail (not enrolled) → open the activation modal ──
    await courseDetail.goto(courseId)
    await expect(courseDetail.activateCodeButton).toBeVisible()
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()

    // ── Stage 2: Invalid code → 400 → inline error ─────────────────────────
    await modal.activate(INVALID_CODE)

    // The backend rejects the code (400); the modal stays open and shows the
    // error inline so the user can correct it.
    await expect(modal.errorText(INVALID_CODE_ERROR)).toBeVisible()
    await expect(modal.dialog).toBeVisible()
    // The input is still editable so the user can enter a corrected code.
    await expect(modal.codeInput).toBeEditable()

    // ── Stage 3: Retry with a valid code → success → enrolled ──────────────
    await modal.activate(ACTIVATION_CODE)

    // Activation succeeds (204) and the page refreshes into the enrolled state.
    await expect(modal.dialog).toHaveCount(0)
    await expect(courseDetail.continueLink).toBeVisible()
    await expect(courseDetail.viewAllVideosLink).toBeVisible()
  })

  test('cancels the activation after an error without enrolling', async ({
    signedInPage: page,
  }) => {
    const home = new HomeSignedInPage(page)
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)

    // Derive the backend-specific course id from the catalog card.
    await home.goto()
    const courseId = courseIdFromHref(
      await home.courseCard(COURSE_NAME).getAttribute('href'),
    )

    // Open the modal and trigger the error with an invalid code.
    await courseDetail.goto(courseId)
    await courseDetail.activateCodeButton.click()
    await expect(modal.dialog).toBeVisible()
    await modal.activate(INVALID_CODE)
    await expect(modal.errorText(INVALID_CODE_ERROR)).toBeVisible()

    // Cancel closes the modal; the user is still not enrolled.
    await modal.cancelButton.click()
    await expect(modal.dialog).toHaveCount(0)
    await expect(courseDetail.continueLink).toHaveCount(0)
    await expect(courseDetail.activateCodeButton).toBeVisible()
  })
})