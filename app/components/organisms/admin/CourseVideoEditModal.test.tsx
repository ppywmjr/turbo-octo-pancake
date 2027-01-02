// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

import type { VideoDraft } from '@/app/types/admin'
import CourseVideoEditModal from '@/app/components/organisms/admin/CourseVideoEditModal'

const VIDEO: VideoDraft = {
  key: 'v1',
  title: 'Original Title',
  url: 'https://example.com/v1',
  thumbnail: 'https://example.com/v1.jpg',
}

function inputValue(labelText: string): string {
  return (screen.getByLabelText(labelText) as HTMLInputElement).value
}

function renderModal(overrides: Partial<React.ComponentProps<typeof CourseVideoEditModal>> = {}) {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  render(<CourseVideoEditModal video={VIDEO} onClose={onClose} onSaved={onSaved} {...overrides} />)
  return { onClose, onSaved }
}

describe('CourseVideoEditModal (draft-only edit)', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the current draft values', () => {
    renderModal()
    expect(inputValue('Title')).toBe('Original Title')
    expect(inputValue('Video URL')).toBe('https://example.com/v1')
    expect(inputValue('Thumbnail URL')).toBe('https://example.com/v1.jpg')
  })

  it('hands the trimmed values to onSaved and closes — never fetches', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { onClose, onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  Renamed  ' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: ' https://new.example/v ' } })
    fireEvent.change(screen.getByLabelText('Thumbnail URL'), { target: { value: 'https://new.example/t.jpg' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(onSaved).toHaveBeenCalledWith({
      title: 'Renamed',
      url: 'https://new.example/v',
      thumbnail: 'https://new.example/t.jpg',
    })
    expect(onClose).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('normalises the URL through the http(s) sanitiser', () => {
    const { onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Video URL'), {
      target: { value: 'http://example.com/a%20b' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const [values] = onSaved.mock.calls[0]
    expect(values.url.startsWith('http://example.com/')).toBe(true)
  })

  it('validates empty title or URL without saving', () => {
    const { onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toContain('Title is required')

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'T' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toContain('Video URL is required')

    expect(onSaved).not.toHaveBeenCalled()
  })

  it('rejects a non-http(s) URL', () => {
    const { onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Video URL'), {
      target: { value: 'javascript:alert(1)' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('rejects a non-http(s) thumbnail URL', () => {
    const { onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Thumbnail URL'), {
      target: { value: 'javascript:alert(1)' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('closes on Escape without saving', () => {
    const { onClose, onSaved } = renderModal()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('closes on an overlay click', () => {
    const { onClose } = renderModal()

    fireEvent.click(screen.getByRole('dialog'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not close when clicking inside the modal content', () => {
    const { onClose } = renderModal()

    fireEvent.click(screen.getByRole('heading', { name: 'Edit video' }))

    expect(onClose).not.toHaveBeenCalled()
  })

  it('Cancel closes without saving', () => {
    const { onClose, onSaved } = renderModal()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Nope' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onClose).toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })
})