import type { Locator, Page } from '@playwright/test'

/**
 * Page object for the activation code modal (see
 * app/components/molecules/ActivationCodeModal.tsx).
 *
 * The modal is rendered in the main document (not an iframe) with
 * `role="dialog"`, so it is addressable directly on the page.
 */
export class ActivationCodeModal {
  readonly page: Page

  /** The modal dialog. */
  readonly dialog: Locator
  /** The activation code input. */
  readonly codeInput: Locator
  /** The "Activate" submit button (shows "Activating…" while submitting). */
  readonly activateButton: Locator
  /** The "Cancel" button. */
  readonly cancelButton: Locator

  constructor(page: Page) {
    this.page = page
    this.dialog = page.getByRole('dialog')
    this.codeInput = page.locator('#activation-code-input')
    this.activateButton = page.getByRole('button', { name: 'Activate', exact: true })
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true })
  }

  /** The inline error message shown under the input (e.g. after a 400). */
  errorText(message: string): Locator {
    return this.page.getByText(message, { exact: true })
  }

  /** Enter a code and submit it. */
  async activate(code: string): Promise<void> {
    await this.codeInput.fill(code)
    await this.activateButton.click()
  }
}
