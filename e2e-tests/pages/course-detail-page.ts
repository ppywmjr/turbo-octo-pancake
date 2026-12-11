import type { Locator, Page } from '@playwright/test'
import { videoIdFromHref } from '../test-data'

/**
 * Page object for the course detail page (signed-out state).
 *
 * Covers the course banner, price, subscribe actions and the locked syllabus
 * preview shown to signed-out visitors (see app/courses/[id]/page.tsx).
 */
export class CourseDetailPage {
  readonly page: Page

  /** The <article> wrapping the whole course detail. */
  readonly article: Locator
  /** "Proceed to payment" button. */
  readonly proceedToPaymentButton: Locator
  /** "Activate code" button. */
  readonly activateCodeButton: Locator
  /** "What you'll learn" syllabus heading (h3). */
  readonly syllabusHeading: Locator
  /** Enrolled-only "Continue" link (absent when signed out). */
  readonly continueLink: Locator
  /** Enrolled-only "View all videos" link (absent when signed out). */
  readonly viewAllVideosLink: Locator

  constructor(page: Page) {
    this.page = page
    this.article = page.locator('article')
    this.proceedToPaymentButton = page.getByRole('button', { name: 'Proceed to payment' })
    this.activateCodeButton = page.getByRole('button', { name: 'Activate code' })
    this.syllabusHeading = page.getByRole('heading', { name: "What you'll learn", level: 3 })
    this.continueLink = page.getByRole('link', { name: 'Continue' })
    this.viewAllVideosLink = page.getByRole('link', { name: 'View all videos' })
  }

  /** Navigate to a course's detail page. */
  async goto(courseId: string): Promise<void> {
    await this.page.goto(`/courses/${courseId}`)
  }

  /** Course title (h2). */
  courseTitle(name: string): Locator {
    return this.page.getByRole('heading', { name, level: 2 })
  }

  /** Course description. */
  description(text: string): Locator {
    return this.page.getByText(text)
  }

  /** Course price. */
  price(text: string): Locator {
    return this.page.getByText(text)
  }

  /** Billing info line (e.g. "Billed per month"). */
  billingInfo(text: string): Locator {
    return this.page.getByText(text)
  }

  /** The syllabus list, filtered to the one containing `filterText`. */
  syllabus(filterText: string): Locator {
    return this.page.getByRole('list').filter({ hasText: filterText })
  }

  /** A single syllabus item (locked preview: plain text, not a link). */
  syllabusItem(text: string): Locator {
    return this.syllabus(text).getByText(text)
  }

  /**
   * The video id of the syllabus link with the given title text (enrolled
   * state only — in the locked preview the syllabus items are plain text).
   * The id is derived from the link's href, so this works against both the
   * mock server's slug ids and the real backend's UUIDs (see test-data.ts).
   */
  async syllabusVideoId(videoTitle: string): Promise<string> {
    const href = await this.page
      .getByRole('link')
      .filter({ hasText: videoTitle })
      .first()
      .getAttribute('href')
    return videoIdFromHref(href)
  }

  /** Click "Proceed to payment". */
  async clickProceedToPayment(): Promise<void> {
    await this.proceedToPaymentButton.click()
  }
}
