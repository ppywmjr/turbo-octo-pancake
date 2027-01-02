import type { Page } from '@playwright/test'

/**
 * Deterministic stand-in for the YouTube IFrame API.
 *
 * `YoutubePlayer` loads https://www.youtube.com/iframe_api and drives the
 * player through `window.YT.Player` (play/pause/seek/getCurrentTime/
 * getDuration/playback rates + onReady/onStateChange). This shim implements
 * exactly that surface in-page, so the playback-dependent journeys:
 *
 *  - never touch the network (no YouTube CDN, no iframe boot, no autoplay
 *    policy surprises — onReady fires and playback "starts" immediately);
 *  - report deterministic progress (time advances at 1s/s from the restored
 *    position, duration fixed at 10 minutes);
 *  - run fast (no iframe load waits in the tests).
 *
 * Install with `stubYouTube(page)` BEFORE navigating to a page that renders
 * the player. Routes only match the API script — everything else (including
 * YouTube thumbnail images on i.ytimg.com, which the VRT baselines include)
 * is untouched.
 *
 * Not used by journeys that deliberately exercise the real embed; opt in per
 * spec (see browse-courses-and-watch-videos / resume-a-video).
 */

const STUB_SCRIPT = `(() => {
  const DURATION_SECONDS = 600
  const RATES = [0.25, 0.5, 1, 1.5, 2]
  const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 }

  class FakePlayer {
    constructor(element, options) {
      this._options = options || {}
      this._events = this._options.events || {}
      this._current = 0
      this._playing = false
      this._rate = 1
      this._startedAt = 0
      // The real API fires onReady once the (iframe) player has booted; a
      // short delay keeps the boot sequence realistic without any network.
      setTimeout(() => this._emit('onReady', { target: this }), 50)
    }

    _emit(name, payload) {
      const handler = this._events[name]
      if (typeof handler === 'function') handler.call(this, payload)
    }

    playVideo() {
      if (!this._playing) {
        this._playing = true
        this._startedAt = performance.now()
      }
      this._emit('onStateChange', { data: STATE.PLAYING })
    }

    pauseVideo() {
      if (this._playing) {
        this._current = this.getCurrentTime()
        this._playing = false
      }
      this._emit('onStateChange', { data: STATE.PAUSED })
    }

    seekTo(seconds) {
      this._current = Number(seconds) || 0
      this._startedAt = performance.now()
    }

    getCurrentTime() {
      if (!this._playing) return this._current
      const elapsed = ((performance.now() - this._startedAt) / 1000) * this._rate
      return Math.min(this._current + elapsed, DURATION_SECONDS)
    }

    getDuration() {
      return DURATION_SECONDS
    }

    setPlaybackRate(rate) {
      if (this._playing) {
        this._current = this.getCurrentTime()
        this._startedAt = performance.now()
      }
      this._rate = RATES.includes(rate) ? rate : 1
    }

    getAvailablePlaybackRates() {
      return RATES.slice()
    }

    destroy() {
      this._playing = false
    }
  }

  window.YT = { Player: FakePlayer, PlayerState: STATE }
  if (typeof window.onYouTubeIframeAPIReady === 'function') {
    window.onYouTubeIframeAPIReady()
  }
})()`

/**
 * Serve the YouTube IFrame API shim for every subsequent request on this
 * page. Call before navigating to a page that renders `YoutubePlayer`.
 */
export async function stubYouTube(page: Page): Promise<void> {
  await page.route('https://www.youtube.com/iframe_api*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: STUB_SCRIPT,
    }),
  )
}