import type { Locator, Page } from '@playwright/test'

/**
 * Page object for the home page (signed-in state).
 *
 * - No courses: a "Browse courses" grid — every course, each linking to its
 *   detail page (the place to subscribe).
 * - With courses: "My Courses" (enrolled) plus "More courses" (not enrolled)
 *   — all cards link to the course detail page.
 * (see app/home/HomeSignedIn.tsx)
 */
export class HomeSignedInPage {
  readonly page: Page

  /** "Browse courses" section heading (h2) — shown when there are no courses. */
  readonly browseCoursesHeading: Locator
  /** "My Courses" section heading (h2) — shown when there are enrolled courses. */
  readonly myCoursesHeading: Locator
  /** "More courses" section heading (h2) — the not-enrolled catalog. */
  readonly moreCoursesHeading: Locator

  constructor(page: Page) {
    this.page = page
    this.browseCoursesHeading = page.getByRole('heading', { name: 'Browse courses', level: 2 })
    this.myCoursesHeading = page.getByRole('heading', { name: 'My Courses', level: 2 })
    this.moreCoursesHeading = page.getByRole('heading', { name: 'More courses', level: 2 })
  }

  /** Navigate to the home page. */
  async goto(): Promise<void> {
    await this.page.goto('/')
  }

  /**
   * A course card by its accessible name. All cards ("Browse courses" /
   * "My Courses" / "More courses") link to `/courses/{id}` — the course
   * detail page.
   */
  courseCard(name: string): Locator {
    return this.page.getByRole('link', { name })
  }

  /**
   * The catalogue card titles in display order — the sort-order assertion
   * surface (the backend lists courses by sortOrder, ties by createdAt).
   */
  async courseCardOrder(): Promise<string[]> {
    const cards = this.page.locator('a[href^="/courses/"][aria-label]')
    const count = await cards.count()
    const titles: string[] = []
    for (let i = 0; i < count; i++) {
      titles.push((await cards.nth(i).getAttribute('aria-label')) ?? '')
    }
    return titles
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
