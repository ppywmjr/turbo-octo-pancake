import type { Locator, Page } from '@playwright/test'
import { videoIdFromHref } from '../test-data'

/**
 * Page object for a course's videos page (see app/courses/[id]/videos/page.tsx).
 * Kept for users who bookmarked the URL — the main flow reaches the same video
 * grid via the course detail page.
 *
 * Shows a "Back to course" link, the course title as the section heading, and a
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

  /** "Back to course" link (to the course detail page). */
  readonly backToCourseLink: Locator

  constructor(page: Page) {
    this.page = page
    this.backToCourseLink = page.getByRole('link', { name: 'Back to course' })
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

  /**
   * A video card identified by the title text it contains (the card's link
   * text embeds the title). Used to derive the (backend-specific) video id
   * from the card's href — see test-data.ts.
   */
  videoCardByTitle(title: string): Locator {
    return this.page.locator('a[href*="/videos/"]').filter({ hasText: title })
  }

  /**
   * The video id of the card containing `title` (derived from its href, so
   * this works against both the mock server's slug ids and the real backend's
   * UUIDs).
   */
  async videoIdByTitle(title: string): Promise<string> {
    const href = await this.videoCardByTitle(title).getAttribute('href')
    return videoIdFromHref(href)
  }

  /** Click a video card to open its player page. */
  async openVideo(courseId: string, videoId: string): Promise<void> {
    await this.videoCard(courseId, videoId).click()
  }
}
