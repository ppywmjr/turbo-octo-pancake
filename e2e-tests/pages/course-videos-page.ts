import type { Locator, Page } from '@playwright/test'

/**
 * Page object for a course's videos page (see app/courses/[id]/videos/page.tsx).
 *
 * Shows a "Back to home" link, the course title as the section heading, and a
 * grid of video cards. Each card links to the video's player page and carries a
 * status badge: "Watched" (green) when `watched`, "In Progress" (yellow) when
 * `progressSecs > 0`, or none.
 *
 * NOTE: the mock server keeps video progress per Clerk session (each test gets
 * a fresh session, so its seeded progress is isolated from other tests). Badges
 * reflect the session's own playback — see the journey specs for which videos
 * each test plays.
 */
export class CourseVideosPage {
  readonly page: Page

  /** "Back to home" link. */
  readonly backToHomeLink: Locator

  constructor(page: Page) {
    this.page = page
    this.backToHomeLink = page.getByRole('link', { name: 'Back to home' })
  }

  /** Navigate to a course's videos page. */
  async goto(courseId: string): Promise<void> {
    await this.page.goto(`/courses/${courseId}/videos`)
  }

  /** The course title, rendered as the section heading (h2). */
  courseTitle(name: string): Locator {
    return this.page.getByRole('heading', { name, level: 2 })
  }

  /**
   * A video card by its target href (the whole card is a link to the player
   * page). Locating by href is robust to the card's accessible name, which
   * embeds the (mutable) progress seconds.
   */
  videoCard(courseId: string, videoId: string): Locator {
    return this.page.locator(`a[href="/courses/${courseId}/videos/${videoId}"]`)
  }

  /** The status badge text ("Watched" / "In Progress") within a video card. */
  videoCardBadge(courseId: string, videoId: string, text: string): Locator {
    return this.videoCard(courseId, videoId).getByText(text, { exact: true })
  }

  /** Click a video card to open its player page. */
  async openVideo(courseId: string, videoId: string): Promise<void> {
    await this.videoCard(courseId, videoId).click()
  }
}
