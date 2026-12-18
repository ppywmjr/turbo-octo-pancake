// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

// ---- Mock YT player ----

const mockSeekTo = vi.fn()
const mockPlayVideo = vi.fn()
const mockPauseVideo = vi.fn()
const mockGetCurrentTime = vi.fn().mockReturnValue(0)
const mockGetDuration = vi.fn().mockReturnValue(0)
const mockSetPlaybackRate = vi.fn()
const mockDestroy = vi.fn()

const mockPlayerInstance = {
  seekTo: mockSeekTo,
  playVideo: mockPlayVideo,
  pauseVideo: mockPauseVideo,
  getCurrentTime: mockGetCurrentTime,
  getDuration: mockGetDuration,
  setPlaybackRate: mockSetPlaybackRate,
  destroy: mockDestroy,
}

type CapturedEvents = {
  onReady?: (e: { target: typeof mockPlayerInstance }) => void
  onStateChange?: (e: { data: number }) => void
}

let capturedEvents: CapturedEvents = {}

const MockYTPlayer = vi.fn(function mockYTPlayer(
  _: HTMLElement,
  options: { videoId: string; events?: CapturedEvents },
) {
  capturedEvents = options.events ?? {}
  return mockPlayerInstance
})

import YoutubePlayer from '@/app/components/organisms/YoutubePlayer'

const PROPS = {
  videoId: 'vid-1',
  ytVideoId: 'yt-abc',
  title: 'Test Video',
  courseId: 'course-1',
}

// Helpers
const YT_PLAYING = 1
const YT_PAUSED = 2

describe('YoutubePlayer', () => {
  beforeEach(() => {
    capturedEvents = {}
    vi.stubGlobal('YT', { Player: MockYTPlayer, PlayerState: { PLAYING: YT_PLAYING } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    vi.spyOn(console, 'log').mockImplementation(() => { })
    // Set cookie consent so YoutubePlayer renders the player instead of placeholder
    localStorage.setItem('cookie_consent_given', 'true')
    MockYTPlayer.mockClear()
    mockSeekTo.mockClear()
    mockPlayVideo.mockClear()
    mockPauseVideo.mockClear()
    mockGetCurrentTime.mockReturnValue(0)
    mockGetDuration.mockReturnValue(0)
    mockSetPlaybackRate.mockClear()
    vi.mocked(fetch).mockClear()
  })

  afterEach(() => {
    cleanup()
    localStorage.removeItem('cookie_consent_given')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('creates a YT.Player with the ytVideoId', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} ytVideoId="yt-abc" />) })

    expect(MockYTPlayer).toHaveBeenCalledOnce()
    expect(MockYTPlayer.mock.calls[0][1]).toMatchObject({ videoId: 'yt-abc' })
  })

  it('seeks to 1 second when initialProgressSecs is 0', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} initialProgressSecs={0} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    expect(mockSeekTo).toHaveBeenCalledWith(1, true)
  })

  it('seeks to initialProgressSecs on player ready', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} initialProgressSecs={120} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    expect(mockSeekTo).toHaveBeenCalledWith(120, true)
  })

  it('calls playVideo when overlay is clicked while paused', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })

    expect(mockPlayVideo).toHaveBeenCalledOnce()
  })

  it('calls pauseVideo when overlay is clicked while playing', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    // Simulate user clicking play (which calls playVideo, then YouTube sends PLAYING state)
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })
    // Now YouTube reports playing state (after user-initiated playVideo call)
    act(() => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })

    // Verify overlay now shows pause label
    const overlayAfter = screen.getByRole('button', { name: /pause test video/i })
    act(() => { fireEvent.click(overlayAfter) })

    expect(mockPauseVideo).toHaveBeenCalledOnce()
  })

  it('sends progress to the API every 5 seconds while playing', async () => {
    vi.useFakeTimers()
    mockGetCurrentTime.mockReturnValue(30)
    mockGetDuration.mockReturnValue(100)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    // Simulate user clicking play, then YouTube reports playing state
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })
    act(() => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })
    await vi.advanceTimersByTimeAsync(5000)

    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      '/api/courses/course-1/videos/vid-1/progress',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ progressSecs: 30 }),
      }),
    )
  })

  it('includes watched: true when progress is >= 95%', async () => {
    vi.useFakeTimers()
    mockGetCurrentTime.mockReturnValue(96)
    mockGetDuration.mockReturnValue(100)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    // Simulate user clicking play, then YouTube reports playing state
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })
    act(() => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })
    await vi.advanceTimersByTimeAsync(5000)

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)
    expect(body.watched).toBe(true)
    expect(body.progressSecs).toBe(96)
  })

  it('does not include watched when progress is below 95%', async () => {
    vi.useFakeTimers()
    mockGetCurrentTime.mockReturnValue(90)
    mockGetDuration.mockReturnValue(100)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    // Simulate user clicking play, then YouTube reports playing state
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })
    act(() => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })
    await vi.advanceTimersByTimeAsync(5000)

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)
    expect(body.watched).toBeUndefined()
  })

  it('stops sending progress updates when paused', async () => {
    vi.useFakeTimers()
    mockGetCurrentTime.mockReturnValue(30)
    mockGetDuration.mockReturnValue(100)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    // Simulate user clicking play, then YouTube reports playing state
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })
    act(() => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })
    // Now pause via overlay, then YouTube reports paused state
    act(() => { fireEvent.click(overlay) })
    act(() => { capturedEvents.onStateChange?.({ data: YT_PAUSED }) })
    await vi.advanceTimersByTimeAsync(5000)

    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })

  it('updates displayed time when seek bar value changes', async () => {
    mockGetDuration.mockReturnValue(200)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    const seekBar = screen.getByLabelText('Seek')
    act(() => { fireEvent.change(seekBar, { target: { value: '60' } }) })

    expect(screen.getByText('01:00')).toBeTruthy()
  })

  it('sets scrubbing flag on mousedown and seeks on mouseup', async () => {
    mockGetDuration.mockReturnValue(200)

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    const seekBar = screen.getByLabelText('Seek')
    act(() => { fireEvent.mouseDown(seekBar) })
    // Simulate dragging by changing the value, then committing on mouseUp
    act(() => { fireEvent.change(seekBar, { target: { value: '90' } }) })
    act(() => { fireEvent.mouseUp(seekBar) })

    expect(mockSeekTo).toHaveBeenCalledWith(90, true)
  })

  it('requests fullscreen on the wrapper when not already in fullscreen', async () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined)
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const wrapper = document.querySelector('.aspect-video') as HTMLElement
    wrapper.requestFullscreen = requestFullscreen

    Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })

    const fullscreenBtn = screen.getByLabelText('Toggle fullscreen')
    act(() => { fireEvent.click(fullscreenBtn) })

    expect(requestFullscreen).toHaveBeenCalledOnce()
  })

  it('exits fullscreen when already in fullscreen', async () => {
    const exitFullscreen = vi.fn().mockResolvedValue(undefined)
    document.exitFullscreen = exitFullscreen

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })
    const wrapper = document.querySelector('.aspect-video') as HTMLElement
    Object.defineProperty(document, 'fullscreenElement', { value: wrapper, configurable: true })

    const fullscreenBtn = screen.getByLabelText('Toggle fullscreen')
    act(() => { fireEvent.click(fullscreenBtn) })

    expect(exitFullscreen).toHaveBeenCalledOnce()
  })

  it('toggles play via the overlay keyboard Enter key', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.keyDown(overlay, { key: 'Enter' }) })

    expect(mockPlayVideo).toHaveBeenCalledOnce()
  })

  it('toggles play via the overlay keyboard Space key', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.keyDown(overlay, { key: ' ' }) })

    expect(mockPlayVideo).toHaveBeenCalledOnce()
  })

  it('does nothing when a non-activation key is pressed on the overlay', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.keyDown(overlay, { key: 'ArrowRight' }) })

    expect(mockPlayVideo).not.toHaveBeenCalled()
  })

  it('prevents the context menu from appearing on the overlay', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const overlay = screen.getByRole('button', { name: /play test video/i })
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    act(() => { overlay.dispatchEvent(event) })

    expect(event.defaultPrevented).toBe(true)
  })

  it('renders a playback speed selector with all options', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const select = screen.getByLabelText('Speed')
    expect(select).toBeTruthy()

    const options = await screen.findAllByRole('option') as HTMLOptionElement[]
    const optionValues = options.map((o) => o.value).sort((a, b) => Number(a) - Number(b))
    expect(optionValues).toEqual(['0.25', '0.5', '0.75', '1', '1.25', '1.5', '2'])
  })

  it('calls setPlaybackRate when speed selector changes', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const select = screen.getByLabelText('Speed')
    act(() => { fireEvent.change(select, { target: { value: '1.5' } }) })

    expect(mockSetPlaybackRate).toHaveBeenCalledWith(1.5)
  })

  it('updates playback rate when changing from default to 0.75x', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    const select = screen.getByLabelText('Speed')
    act(() => { fireEvent.change(select, { target: { value: '0.75' } }) })

    expect(mockSetPlaybackRate).toHaveBeenCalledWith(0.75)
  })

  it('does not pause when user clicks play and then state changes', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    // Simulate user clicking play
    const overlay = screen.getByRole('button', { name: /play test video/i })
    act(() => { fireEvent.click(overlay) })

    // Now simulate YouTube state change to playing
    await act(async () => { capturedEvents.onStateChange?.({ data: YT_PLAYING }) })

    // pauseVideo should NOT have been called (user initiated play)
    expect(mockPauseVideo).not.toHaveBeenCalled()
  })

  it('seeks to initialProgressSecs on ready when progress exists', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} initialProgressSecs={120} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    expect(mockSeekTo).toHaveBeenCalledWith(120, true)
  })

  it('calls playVideo after seekTo when initialProgressSecs > 0 to start playback immediately', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} initialProgressSecs={120} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    expect(mockSeekTo).toHaveBeenCalledWith(120, true)
    expect(mockPlayVideo).toHaveBeenCalledOnce()
    expect(mockPauseVideo).not.toHaveBeenCalled()
  })

  it('calls playVideo on ready when there is no saved progress', async () => {
    await act(async () => { render(<YoutubePlayer {...PROPS} initialProgressSecs={0} />) })
    await act(async () => { capturedEvents.onReady?.({ target: mockPlayerInstance }) })

    expect(mockSeekTo).toHaveBeenCalledWith(1, true)
    expect(mockPlayVideo).toHaveBeenCalledOnce()
    expect(mockPauseVideo).not.toHaveBeenCalled()
  })

  it('does not load YouTube player when cookie consent has not been given', async () => {
    // Remove consent set in beforeEach
    localStorage.removeItem('cookie_consent_given')

    await act(async () => { render(<YoutubePlayer {...PROPS} />) })

    // Should show placeholder instead of player
    expect(screen.getByText('Cookie consent was rejected')).toBeTruthy()
    expect(screen.getByText(/This video requires YouTube cookies which you have declined/)).toBeTruthy()

    // YT.Player should never have been called
    expect(MockYTPlayer).not.toHaveBeenCalled()
  })
})
