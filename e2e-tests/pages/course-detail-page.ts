import type { Locator, Page } from '@playwright/test'
import { videoIdFromHref } from '../test-data'

/**
 * Page object for the course detail page (see app/courses/[id]/page.tsx).
 *
 * Signed out / not enrolled: the course banner, price, subscribe actions and
 * a locked preview grid of video cards (padlock, no links, course thumbnail).
 * Enrolled: a "Videos" grid of video cards, each linking to the video's player
 * page with a status badge ("Watched" / "In Progress").
 */
export class CourseDetailPage {
  readonly page: Page

  /**
   * The layout's <main> — the outer one (the page renders a nested <main>
   * via CenterLayout). Screenshot this rather than the <article> so the
   * full-bleed course banner (which spans edge-to-edge above the article)
   * is included in the shot.
   */
  readonly mainContent: Locator
  /** "Proceed to payment" button. */
  readonly proceedToPaymentButton: Locator
  /** "Have a code?" button. */
  readonly activateCodeButton: Locator
  /** Locked-preview heading (h3, not-enrolled state). */
  readonly syllabusHeading: Locator
  /** Enrolled-only "Videos" heading (h3, above the video card grid). */
  readonly videosHeading: Locator
  /** "Find your next course" band heading (h3, bottom of the page). */
  readonly suggestionsHeading: Locator

  constructor(page: Page) {
    this.page = page
    this.mainContent = page.locator('main').first()
    this.proceedToPaymentButton = page.getByRole('button', { name: 'Proceed to payment' })
    this.activateCodeButton = page.getByRole('button', { name: 'Have a code?' })
    this.syllabusHeading = page.getByRole('heading', { name: "What you'll learn", level: 3 })
    this.videosHeading = page.getByRole('heading', { name: 'Videos', level: 3 })
    this.suggestionsHeading = page.getByRole('heading', { name: 'Find your next course', level: 3 })
  }

  /**
   * A course card in the "Find your next course" band (the whole card is a
   * link to the course detail page, labelled with the course title). Assert
   * `suggestionsHeading` is visible first — the card names are unique on the
   * page, so the band heading is what ties them together.
   */
  suggestionCard(name: string): Locator {
    return this.page.getByRole('link', { name })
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

  /**
   * A locked preview video card in the not-enrolled grid, identified by the
   * title text it shows. Locked cards are plain (non-link) grid cards with a
   * padlock overlay.
   */
  lockedVideoCard(title: string): Locator {
    return this.page.locator('article div[aria-label]').filter({ hasText: title })
  }

  /**
   * A video card in the enrolled "Videos" grid, by its target href (the whole
   * card is a link to the player page).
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
   * The video id of the enrolled "Videos" grid card containing `title`
   * (derived from its href, so this works against both the mock server's slug
   * ids and the real backend's UUIDs).
   */
  async videoIdByTitle(videoTitle: string): Promise<string> {
    const href = await this.videoCardByTitle(videoTitle).first().getAttribute('href')
    return videoIdFromHref(href)
  }

  /** Click a video card to open its player page. */
  async openVideo(courseId: string, videoId: string): Promise<void> {
    await this.videoCard(courseId, videoId).click()
  }

  /** Click "Proceed to payment". */
  async clickProceedToPayment(): Promise<void> {
    await this.proceedToPaymentButton.click()
  }
}
