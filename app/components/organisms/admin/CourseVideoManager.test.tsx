// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

import type { AdminCourseVideo } from '@/app/types/admin'
import CourseVideoManager from '@/app/components/organisms/admin/CourseVideoManager'

const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

function makeVideo(id: string, title: string, position: number): AdminCourseVideo {
  return { id, title, url: `https://example.com/${id}`, thumbnail: '', position }
}

const VIDEOS = [makeVideo('v1', 'First Video', 1), makeVideo('v2', 'Second Video', 2)]

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** A fetch stub that answers the apply-draft POST and nothing else by default. */
function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
    handler(String(url), init),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function applyDraftOk(newVideoIdMap: Record<string, string> = {}) {
  return jsonResponse(200, {
    success: true,
    data: { videoIds: [], newVideoIdMap, teaserVideoId: null },
  })
}

function saveButton() {
  return screen.getByRole('button', { name: /Save changes|Saved|Saving/ })
}

describe('CourseVideoManager (draft editing)', () => {
  beforeEach(() => {
    stubFetch(() => applyDraftOk())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('renders the videos in order and starts clean (Save disabled, says Saved)', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('First Video')).toBeDefined()
    expect(saveButton().hasAttribute('disabled')).toBe(true)
    expect(saveButton().textContent).toBe('Saved')
    expect(screen.getByRole('button', { name: 'Discard' }).hasAttribute('disabled')).toBe(true)
  })

  it('detach is draft-local: the row goes, nothing is written', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])

    expect(screen.queryByText('First Video')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    // Dirty now: Save enabled.
    expect(saveButton().hasAttribute('disabled')).toBe(false)
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('detaching the teaser auto-clears it and surfaces a notice', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId="v1" />)

    expect(screen.getByText('Teaser')).toBeDefined()
    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])

    expect(screen.queryByText('Teaser')).toBeNull()
    expect(screen.getByText(/Teaser cleared/)).toBeDefined()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('set/unset teaser and move up/down only mutate local state', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getAllByRole('button', { name: 'Set teaser' })[1])
    expect(screen.getByRole('button', { name: 'Unset teaser' })).toBeDefined()

    fireEvent.click(screen.getByLabelText('Move First Video down'))
    // Rows reordered locally: Second Video is now first.
    const rows = screen.getAllByRole('listitem')
    expect(rows[0].textContent).toContain('Second Video')

    expect(fetch).not.toHaveBeenCalled()
  })

  it('move up reorders rows locally', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Move Second Video up'))

    const rows = screen.getAllByRole('listitem')
    expect(rows[0].textContent).toContain('Second Video')
    expect(rows[1].textContent).toContain('First Video')
    expect(fetch).not.toHaveBeenCalled()
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('unsetting the teaser clears the badge, draft-local', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId="v1" />)

    fireEvent.click(screen.getByRole('button', { name: 'Unset teaser' }))

    expect(screen.queryByText('Teaser')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('Save posts the whole draft once and resets to clean', async () => {
    const fetchMock = stubFetch(() => applyDraftOk())
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`/api/admin/courses/${COURSE_ID}/apply-draft`)
    expect((init as RequestInit).method).toBe('POST')
    const body = JSON.parse((init as RequestInit).body as string)
    // The reordered draft, posted as the complete desired state.
    expect(body.videoIds).toEqual(['v2', 'v1'])
    expect(body.newVideos).toEqual([])
    expect(body.teaserVideoId).toBeNull()

    // Back to clean after a successful save.
    await waitFor(() => {
      expect(saveButton().textContent).toBe('Saved')
    })
  })

  it('keeps the draft and shows the error when Save fails', async () => {
    stubFetch(() =>
      jsonResponse(502, {
        error: 'Failed while applying the draft (step: reorder)',
        failedStep: 'reorder',
      }),
    )
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeDefined()
    })
    expect(screen.getByRole('alert').textContent).toContain('reorder')
    // Draft intact: still dirty, reorder still applied locally.
    expect(saveButton().textContent).toBe('Save changes')
    const rows = screen.getAllByRole('listitem')
    expect(rows[0].textContent).toContain('Second Video')
  })

  it('Discard restores the last saved state', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    // Move First down (rows: Second, First), then detach the first row (Second).
    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])
    expect(screen.queryByText('Second Video')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    // Both rows and the original order are back.
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain('First Video')
    expect(rows[1].textContent).toContain('Second Video')
    expect(saveButton().textContent).toBe('Saved')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('blocks saving an empty draft with explanatory messaging', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    // Detach both rows — allowed locally, but not savable.
    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])

    expect(saveButton().hasAttribute('disabled')).toBe(true)
    expect(
      screen.getByText(/A course needs at least one video/),
    ).toBeDefined()
  })

  it('add new video appends a "New" draft row without any write; Save carries newVideos', async () => {
    const fetchMock = stubFetch(() => applyDraftOk({ 'ignored': 'x' }))
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add new video' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Brand New Lesson' } })
    fireEvent.change(screen.getByLabelText('Video URL'), {
      target: { value: 'https://www.youtube.com/watch?v=abc123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    // Row appended locally with the New badge; nothing written yet.
    expect(screen.getByText('Brand New Lesson')).toBeDefined()
    expect(screen.getByText('New')).toBeDefined()
    expect(fetch).not.toHaveBeenCalled()

    fireEvent.click(saveButton())
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string,
    )
    expect(body.newVideos).toHaveLength(1)
    expect(body.newVideos[0]).toMatchObject({
      title: 'Brand New Lesson',
      url: 'https://www.youtube.com/watch?v=abc123',
    })
    expect(body.videoIds).toHaveLength(3)
    // The temp id in videoIds matches the newVideos entry.
    expect(body.videoIds).toContain(body.newVideos[0].tempId)
  })

  it('add existing video appends a draft row locally (search is read-only)', async () => {
    stubFetch((url) => {
      if (url.includes('/api/admin/videos')) {
        return jsonResponse(200, {
          success: true,
          data: [
            {
              id: 'v9',
              title: 'Library Gem',
              url: 'https://example.com/v9',
              thumbnail: '',
              courseCount: 0,
              courses: [],
            },
          ],
        })
      }
      return applyDraftOk()
    })
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add existing video' }))
    fireEvent.change(screen.getByLabelText('Search videos by title'), {
      target: { value: 'gem' },
    })

    // Debounced search (300ms) then the result row appears.
    const addButtons = await screen.findAllByRole('button', { name: 'Add' })
    fireEvent.click(addButtons[0])

    expect(screen.getByText('Library Gem')).toBeDefined()
    // Only the read-only search hit the network — no course writes.
    expect(fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('apply-draft'),
      expect.anything(),
    )
  })

  it('relabels new rows with their real ids after a successful Save', async () => {
    stubFetch((_url, init) => {
      const body = JSON.parse((init as RequestInit).body as string)
      return jsonResponse(200, {
        success: true,
        data: {
          videoIds: body.videoIds,
          newVideoIdMap: { [body.newVideos[0].tempId]: 'real-new-id' },
          teaserVideoId: 'v2',
        },
      })
    })
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add new video' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Brand New Lesson' } })
    fireEvent.change(screen.getByLabelText('Video URL'), {
      target: { value: 'https://www.youtube.com/watch?v=abc123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))
    fireEvent.click(saveButton())

    await waitFor(() => {
      expect(saveButton().textContent).toBe('Saved')
    })
    // The row survives the save, now a real (not "New") video.
    expect(screen.getByText('Brand New Lesson')).toBeDefined()
    expect(screen.queryByText('New')).toBeNull()
    // The saved teaser from the response is adopted.
    expect(screen.getByRole('button', { name: 'Unset teaser' })).toBeDefined()
  })

  it('tolerates a success response without newVideoIdMap or teaserVideoId', async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: { videoIds: ['v2', 'v1'] } }))
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    await waitFor(() => {
      expect(saveButton().textContent).toBe('Saved')
    })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Unset teaser' })).toBeNull()
  })

  it('shows a generic error when Save fails with a non-Error rejection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('boom'))
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByRole('alert').textContent).toContain('Could not save the changes')
    // The draft is intact and still dirty.
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('renders the empty state for a course with no videos', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={[]} teaserVideoId={null} />)

    expect(screen.getByText(/No videos yet/)).toBeDefined()
  })

  it('warns on page close only while the draft is dirty', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    const cleanEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(cleanEvent)
    expect(cleanEvent.defaultPrevented).toBe(false)

    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])

    const dirtyEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirtyEvent)
    expect(dirtyEvent.defaultPrevented).toBe(true)
  })

  it('survives an unparseable save response with an error, keeping the draft', async () => {
    stubFetch(() => new Response('not json at all', { status: 200 }))
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    // Make the draft dirty with a local-only reorder.
    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    expect(await screen.findByRole('alert')).toBeDefined()
    // The draft is intact: both rows still there, still dirty.
    expect(screen.getByText('First Video')).toBeDefined()
    expect(screen.getByText('Second Video')).toBeDefined()
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('clears the teaser-cleared notice when another video becomes teaser', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId="v1" />)

    // Detach the teaser row → notice appears.
    fireEvent.click(screen.getAllByRole('button', { name: 'Detach' })[0])
    expect(screen.getByText(/Teaser cleared/)).toBeDefined()

    // Setting the remaining row as teaser clears the notice.
    fireEvent.click(screen.getByRole('button', { name: 'Set teaser' }))
    expect(screen.queryByText(/Teaser cleared/)).toBeNull()
    expect(screen.getByText('Teaser')).toBeDefined()
  })
})

describe('CourseVideoManager (per-video edit, D6)', () => {
  beforeEach(() => {
    stubFetch(() => applyDraftOk())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('renders an Edit button on existing rows and opens the edit modal', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Edit First Video'))

    expect(screen.getByRole('dialog')).toBeDefined()
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('First Video')
  })

  it('editing is draft-local: the row updates, nothing is written, Save enables', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Edit First Video'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed Video' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: 'https://example.com/renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    // Modal closed, row shows the new values, draft dirty, no request.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Renamed Video')).toBeDefined()
    expect(fetch).not.toHaveBeenCalled()
    expect(saveButton().textContent).toBe('Save changes')
  })

  it('Discard reverts an unsaved video edit', () => {
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Edit First Video'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed Video' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    expect(screen.getByText('First Video')).toBeDefined()
    expect(saveButton().textContent).toBe('Saved')
  })

  it('Save sends updatedVideos for edited existing rows and omits untouched ones', async () => {
    const fetchMock = stubFetch(() => applyDraftOk())
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Edit Second Video'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed Second' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    fireEvent.click(saveButton())

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.videoIds).toEqual(['v1', 'v2'])
    expect(body.updatedVideos).toEqual([
      {
        videoId: 'v2',
        title: 'Renamed Second',
        url: 'https://example.com/v2',
        thumbnail: '',
      },
    ])
  })

  it('Save without any edit sends no updatedVideos key', async () => {
    const fetchMock = stubFetch(() => applyDraftOk())
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    // Dirty the draft via a local-only reorder.
    fireEvent.click(screen.getByLabelText('Move First Video down'))
    fireEvent.click(saveButton())

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string)
    expect(body.updatedVideos).toBeUndefined()
  })

  it('an edit that returns the values to the baseline is not sent', async () => {
    const fetchMock = stubFetch(() => applyDraftOk())
    render(<CourseVideoManager courseId={COURSE_ID} videos={VIDEOS} teaserVideoId={null} />)

    fireEvent.click(screen.getByLabelText('Edit First Video'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Temporary' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    // Edit back to the original values (the row's label follows its title).
    fireEvent.click(screen.getByLabelText('Edit Temporary'))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'First Video' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    // Back to clean — the Save button should be disabled again.
    expect(saveButton().textContent).toBe('Saved')
    expect(saveButton().hasAttribute('disabled')).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})