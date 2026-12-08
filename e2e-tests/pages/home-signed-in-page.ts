import type { Locator, Page } from '@playwright/test'

/**
 * Page object for the home page (signed-in state).
 *
 * - No courses: a "Browse courses" grid — every course, each linking to its
 *   detail page (the place to subscribe).
 * - With courses: "My Courses" (enrolled — cards link to the videos) plus
 *   "More courses" (not enrolled — cards link to the detail page).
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
   * A course card by its accessible name. Catalog cards ("Browse courses" /
   * "More courses") link to `/courses/{id}`; enrolled "My Courses" cards link
   * to `/courses/{id}/videos`. Assert the `href` to tell them apart.
   */
  courseCard(name: string): Locator {
    return this.page.getByRole('link', { name })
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
