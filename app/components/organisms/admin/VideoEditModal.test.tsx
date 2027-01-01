// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

import type { AdminLibraryVideo } from '@/app/types/admin'
import VideoEditModal from '@/app/components/organisms/admin/VideoEditModal'

const VIDEO: AdminLibraryVideo = {
  id: 'v1',
  title: 'Original Title',
  url: 'https://example.com/v1',
  thumbnail: 'https://example.com/v1.jpg',
  courseCount: 1,
  courses: [{ id: 'c1', title: 'Course One' }],
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function inputValue(labelText: string): string {
  return (screen.getByLabelText(labelText) as HTMLInputElement).value
}

function renderModal(overrides: Partial<React.ComponentProps<typeof VideoEditModal>> = {}) {
  const onClose = vi.fn()
  const onUpdated = vi.fn()
  render(<VideoEditModal video={VIDEO} onClose={onClose} onUpdated={onUpdated} {...overrides} />)
  return { onClose, onUpdated }
}

describe('VideoEditModal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('renders the current values', () => {
    renderModal()
    expect(inputValue('Title')).toBe('Original Title')
    expect(inputValue('Video URL')).toBe('https://example.com/v1')
    expect(inputValue('Thumbnail URL')).toBe('https://example.com/v1.jpg')
  })

  it('PATCHes the trimmed values and reports the updated video', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, data: { thumbnail: 'https://new.example/t.jpg' } }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const { onUpdated } = renderModal()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  Renamed  ' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: ' https://new.example/v ' } })
    fireEvent.change(screen.getByLabelText('Thumbnail URL'), { target: { value: 'https://new.example/t.jpg' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/admin/videos/v1')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'Renamed',
      url: 'https://new.example/v',
      thumbnail: 'https://new.example/t.jpg',
    })

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'v1',
          title: 'Renamed',
          url: 'https://new.example/v',
          thumbnail: 'https://new.example/t.jpg',
          courseCount: 1,
        }),
      )
    })
  })

  it('shows the backend error message when the PATCH fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(404, { error: 'Video not found' })),
    )
    renderModal()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('Video not found')
    })
  })

  it('shows a generic error when the failure body is unparseable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('oops', { status: 500 })),
    )
    renderModal()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Request failed (500)')
    })
  })

  it('validates empty title or URL without calling fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderModal()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert').textContent).toContain('Title and URL are required')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('closes on Cancel, Escape and overlay click', () => {
    const a = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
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

  it('does not close when clicking inside the modal content', () => {
    const { onClose } = renderModal()
    fireEvent.click(screen.getByRole('heading', { name: 'Edit video' }))
    expect(onClose).not.toHaveBeenCalled()
  })
})