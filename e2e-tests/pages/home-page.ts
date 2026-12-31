import type { Locator, Page } from '@playwright/test'

/**
 * Page object for the home page (signed-out state).
 *
 * Covers the hero's sign-in link, the free-preview band and the full course
 * catalog shown to signed-out visitors (see app/home/HomeSignedOut.tsx).
 */
export class HomePage {
  readonly page: Page

  /** "Courses" catalog section heading (h2). */
  readonly coursesSectionHeading: Locator
  /**
   * The layout's <main> — the outer one (the page renders a nested <main>).
   * Screenshot this rather than the full page so the header/footer are
   * excluded.
   */
  readonly mainContent: Locator

  constructor(page: Page) {
    this.page = page
    this.coursesSectionHeading = page.getByRole('heading', { name: 'Courses', level: 2 })
    this.mainContent = page.locator('main').first()
  }

  /** Navigate to the home page. */
  async goto(): Promise<void> {
    await this.page.goto('/')
  }

  /** A course catalog card — the whole card links to the course detail page. */
  courseCard(name: string): Locator {
    return this.page.getByRole('link', { name })
  }

  /** Click a course card to open its detail page. */
  async openCourse(name: string): Promise<void> {
    await this.courseCard(name).click()
  }

  /**
   * Hide the Next.js dev indicator (rendered in nextjs-portal's shadow DOM,
   * dev-only) so it can't make screenshots flaky.
   */
  async hideDevIndicator(): Promise<void> {
    await this.page.evaluate(() => {
      const portal = document.querySelector<HTMLElement>('nextjs-portal')
      if (portal) portal.style.display = 'none'
    })
  }
}
