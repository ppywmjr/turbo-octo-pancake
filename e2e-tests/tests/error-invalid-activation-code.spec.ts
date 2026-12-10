import { test, expect } from '../fixtures'
import { CourseDetailPage } from '../pages/course-detail-page'
import { ActivationCodeModal } from '../pages/activation-code-modal'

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
 * Sign-in uses Clerk "Test mode" (see e2e-tests/fixtures/index.ts). The mock
 * server rejects any code starting with "INVALID" with a 400 (mirroring the
 * real backend) and accepts any other non-empty code, so:
 *   - INVALID_CODE  → 400 → inline error
 *   - ACTIVATION_CODE → 201 → BFF 204 → enrolled
 */

const COURSE_ID = 'plan-flutter'
const INVALID_CODE = 'INVALID-CODE-123'
const ACTIVATION_CODE = 'ANY-CODE-WORKS'
const INVALID_CODE_ERROR =
  'The activation code you entered is incorrect. Please check and try again.'

test.describe('User Journey 4 — Error: Invalid Activation Code (Signed In)', () => {
  test('shows an inline error for an invalid code and succeeds on retry', async ({
    signedInPage: page,
  }) => {
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)

    // ── Stage 1: Course detail (not enrolled) → open the activation modal ──
    await courseDetail.goto(COURSE_ID)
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
    const courseDetail = new CourseDetailPage(page)
    const modal = new ActivationCodeModal(page)

    // Open the modal and trigger the error with an invalid code.
    await courseDetail.goto(COURSE_ID)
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
