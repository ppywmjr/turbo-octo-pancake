import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Page object for the video player page (see
 * app/courses/[id]/videos/[videoId]/page.tsx + app/components/organisms/
 * YoutubePlayer.tsx).
 *
 * Shows a "Back to videos" link, a "{course} - {video}" heading, and the
 * YouTube player with custom controls: a current-time readout, a "Seek" range
 * input, a duration readout, and Play/Pause / Speed / Fullscreen controls.
 *
 * The player restores the saved position on load (it seeks to
 * `initialProgressSecs` once the YouTube player is ready), so the current-time
 * readout only shows the restored position after the player has loaded — which
 * makes it a reliable readiness + resume-position signal.
 */
export class VideoPlayerPage {
  readonly page: Page

  /** "Back to course" link (to the course detail page). */
  readonly backToCourseLink: Locator
  /** The seek bar (range input, aria-label "Seek"). */
  readonly seekBar: Locator

  constructor(page: Page) {
    this.page = page
    this.backToCourseLink = page.getByRole('link', { name: 'Back to course' })
    this.seekBar = page.getByLabel('Seek')
  }

  /** Navigate to a video's player page. */
  async goto(courseId: string, videoId: string): Promise<void> {
    await this.page.goto(`/courses/${courseId}/videos/${videoId}`)
  }

  /** The "{course} - {video}" heading (h2). */
  heading(courseTitle: string, videoTitle: string): Locator {
    return this.page.getByRole('heading', { name: `${courseTitle} - ${videoTitle}`, level: 2 })
  }

  /** The current-time readout (left of the seek bar), e.g. "1:21". */
  currentTimeDisplay(time: string): Locator {
    return this.page.getByText(time, { exact: true })
  }

  /**
   * The "← Previous" button (hidden on the course's first video). Its
   * accessible name is always "Previous video: {title}" (aria-label), but the
   * visible " video" word only renders at viewports ≥480px — see
   * prevVideoWord().
   */
  prevVideoLink(): Locator {
    return this.page.getByRole('link', { name: /Previous video/ })
  }

  /**
   * The "Next →" button (hidden on the course's last video). Its accessible
   * name is always "Next video: {title}" (aria-label), but the visible
   * " video" word only renders at viewports ≥400px — see nextVideoWord().
   */
  nextVideoLink(): Locator {
    return this.page.getByRole('link', { name: /Next video/ })
  }

  /**
   * The conditional " video" word inside the Previous button — hidden below
   * 480px so the two buttons fit side by side on narrow viewports.
   */
  prevVideoWord(): Locator {
    return this.prevVideoLink().getByText('video', { exact: true })
  }

  /**
   * The conditional " video" word inside the Next button — hidden below
   * 400px ("Next" is shorter than "Previous", so it can afford the word
   * earlier).
   */
  nextVideoWord(): Locator {
    return this.nextVideoLink().getByText('video', { exact: true })
  }

  /** The Play button (its aria-label toggles to "Pause" while playing). */
  playButton(): Locator {
    return this.page.getByRole('button', { name: 'Play', exact: true })
  }

  /** The Pause button (shown instead of Play while the player is playing). */
  pauseButton(): Locator {
    return this.page.getByRole('button', { name: 'Pause', exact: true })
  }

  /**
   * Wait until the YouTube player has loaded and the current-time readout shows
   * `time`. Because the readout only reflects the restored position once the
   * player is ready, this doubles as a readiness check.
   */
  async waitForPlayerAt(time: string, timeout?: number): Promise<void> {
    await expect(this.currentTimeDisplay(time)).toBeVisible({ timeout })
  }
}
