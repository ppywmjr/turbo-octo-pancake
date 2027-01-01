// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'

import type { AdminLibraryVideo } from '@/app/types/admin'
import AddExistingVideoModal from '@/app/components/organisms/admin/AddExistingVideoModal'

const LIBRARY: AdminLibraryVideo[] = [
  {
    id: 'v9',
    title: 'Library Gem',
    url: 'https://example.com/v9',
    thumbnail: 'https://example.com/v9.jpg',
    courseCount: 0,
    courses: [],
  },
  {
    id: 'v5',
    title: 'On A Course',
    url: 'https://example.com/v5',
    thumbnail: 'https://example.com/v5.jpg',
    courseCount: 1,
    courses: [{ id: 'c1', title: 'Course One' }],
  },
]

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stubSearch(body: unknown = { success: true, data: LIBRARY }, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse(status, body))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderModal(props: Partial<React.ComponentProps<typeof AddExistingVideoModal>> = {}) {
  const onClose = vi.fn()
  const onAdded = vi.fn()
  render(
    <AddExistingVideoModal
      attachedIds={['v5']}
      onClose={onClose}
      onAdded={onAdded}
      {...props}
    />,
  )
  return { onClose, onAdded }
}

describe('AddExistingVideoModal', () => {
  beforeEach(() => {
    stubSearch()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('searches the library (debounced) and adds a pick to the draft', async () => {
    const fetchMock = stubSearch()
    const { onClose, onAdded } = renderModal()

    fireEvent.change(screen.getByLabelText('Search videos by title'), {
      target: { value: 'gem' },
    })

    // Debounced (300ms) search lands, results render.
    expect(await screen.findByText('Library Gem')).toBeDefined()
    expect(screen.getByText('On Course One')).toBeDefined()

    // The search term is forwarded to the BFF.
    const searched = fetchMock.mock.calls.find((c) =>
      String(c[0]).includes('search=gem'),
    )
    expect(searched).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(onAdded).toHaveBeenCalledWith({
      id: 'v9',
      title: 'Library Gem',
      url: 'https://example.com/v9',
      thumbnail: 'https://example.com/v9.jpg',
      position: 0,
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('marks already-attached videos as Added and disabled', async () => {
    renderModal()

    expect(await screen.findByText('On A Course')).toBeDefined()
    const addedButton = screen.getByRole('button', { name: 'Added' })
    expect((addedButton as HTMLButtonElement).disabled).toBe(true)

    // Clicking a disabled button does nothing.
    fireEvent.click(addedButton)
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  it('shows the empty-state message when nothing matches', async () => {
    stubSearch({ success: true, data: [] })
    renderModal()

    expect(await screen.findByText(/No videos found/)).toBeDefined()
  })

  it('shows a search error when the BFF fails', async () => {
    stubSearch({ error: 'boom' }, 500)
    renderModal()

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByRole('alert').textContent).toContain('Search failed (500)')
  })

  it('ignores keys other than Escape', async () => {
    const { onClose } = renderModal()

    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeDefined()
  })

  it('accepts a bare-array response from the BFF', async () => {
    stubSearch(LIBRARY)
    renderModal()

    expect(await screen.findByText('Library Gem')).toBeDefined()
  })

  it('treats a response without a data array as no results', async () => {
    const fetchMock = stubSearch({ success: true })
    renderModal()

    // Wait for the debounced search to actually land before asserting.
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByText(/No videos found/)).toBeDefined()
  })

  it('names the query in the empty-state message', async () => {
    stubSearch({ success: true, data: [] })
    renderModal()

    fireEvent.change(screen.getByLabelText('Search videos by title'), {
      target: { value: 'gem' },
    })

    expect(await screen.findByText(/No videos found for/)).toBeDefined()
  })

  it('ignores aborted searches without showing an error', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(new DOMException('The user aborted a request.', 'AbortError'))
    vi.stubGlobal('fetch', fetchMock)
    renderModal()

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    // Let the rejection settle before asserting no error surfaced.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the searching indicator while the request is in flight', async () => {
    let resolveFetch!: (res: Response) => void
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    renderModal()

    // After the debounce, the request is pending → the indicator shows.
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByText('Searching…')).toBeDefined()

    // Letting the response land clears the indicator.
    resolveFetch(jsonResponse(200, { success: true, data: LIBRARY }))
    expect(await screen.findByText('Library Gem')).toBeDefined()
    expect(screen.queryByText('Searching…')).toBeNull()
  })

  it('skips state updates when the request settles after unmount', async () => {
    let resolveFetch!: (res: Response) => void
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const { unmount } = render(
      <AddExistingVideoModal attachedIds={[]} onClose={vi.fn()} onAdded={vi.fn()} />,
    )

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    unmount()

    // The aborted controller means the finally block must not touch state.
    resolveFetch(jsonResponse(200, { success: true, data: LIBRARY }))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  })

  it('shows a generic message when the failure is not an Error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('string failure'))
    renderModal()

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(screen.getByRole('alert').textContent).toContain('Search failed')
  })

  it('closes on Cancel, Escape and overlay click', async () => {
    const a = renderModal()
    const cancelButton = await screen.findByRole('button', { name: /Done|Cancel|Close/ })
    fireEvent.click(cancelButton)
    expect(a.onClose).toHaveBeenCalledTimes(1)
    cleanup()

    const b = renderModal()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(b.onClose).toHaveBeenCalledTimes(1)
    cleanup()

    const c = renderModal()
    fireEvent.click(screen.getByRole('dialog'))
    expect(c.onClose).toHaveBeenCalledTimes(1)
  })
})