// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

import NewVideoForm from '@/app/components/organisms/admin/NewVideoForm'

function inputValue(labelText: string | RegExp): string {
  return (screen.getByLabelText(labelText) as HTMLInputElement).value
}

function renderForm() {
  const onClose = vi.fn()
  const onCreated = vi.fn()
  render(<NewVideoForm onClose={onClose} onCreated={onCreated} />)
  return { onClose, onCreated }
}

const YT_URL = 'https://www.youtube.com/watch?v=abc123XYZ_9'
const DERIVED_THUMB = 'https://img.youtube.com/vi/abc123XYZ_9/hqdefault.jpg'

describe('NewVideoForm', () => {
  afterEach(() => {
    cleanup()
  })

  it('derives the YouTube thumbnail, previews it, and hands the values to onCreated', () => {
    const { onClose, onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My Video' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: YT_URL } })

    // The derived thumbnail shows in the input and as a preview image.
    expect(inputValue(/Thumbnail URL/)).toBe(DERIVED_THUMB)
    const preview = screen.getByAltText('Thumbnail preview') as HTMLImageElement
    expect(preview.src).toBe(DERIVED_THUMB)

    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(onCreated).toHaveBeenCalledWith({
      title: 'My Video',
      url: YT_URL,
      thumbnail: DERIVED_THUMB,
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the thumbnail empty for non-YouTube URLs', () => {
    const { onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Other' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: 'https://v.example/watch' } })

    expect(inputValue(/Thumbnail URL/)).toBe('')
    expect(screen.queryByAltText('Thumbnail preview')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(onCreated).toHaveBeenCalledWith({
      title: 'Other',
      url: 'https://v.example/watch',
      thumbnail: '',
    })
  })

  it('lets the admin override the derived thumbnail', () => {
    const { onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My Video' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: YT_URL } })
    fireEvent.change(screen.getByLabelText(/Thumbnail URL/), {
      target: { value: 'https://custom.example/t.jpg' },
    })

    expect(inputValue(/Thumbnail URL/)).toBe('https://custom.example/t.jpg')

    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ thumbnail: 'https://custom.example/t.jpg' }),
    )
  })

  it('never renders or submits a non-http(s) thumbnail URL', () => {
    const { onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Evil' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: 'https://v.example/w' } })
    fireEvent.change(screen.getByLabelText(/Thumbnail URL/), {
      target: { value: 'javascript:alert(1)' },
    })

    // The typed text stays in the input for editing, but no preview renders.
    expect(inputValue(/Thumbnail URL/)).toBe('javascript:alert(1)')
    expect(screen.queryByAltText('Thumbnail preview')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ thumbnail: '' }),
    )
  })

  it('rejects a non-http(s) video URL', () => {
    const { onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Evil' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('keeps pre-encoded escapes in thumbnail URLs intact (signed CDN links)', () => {
    const { onCreated } = renderForm()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Signed' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: 'https://v.example/w' } })
    fireEvent.change(screen.getByLabelText(/Thumbnail URL/), {
      target: { value: 'https://cdn.example/t%20h.jpg?sig=a%2Bb' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    // %20 / %2B must not become %2520 / %252B.
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ thumbnail: 'https://cdn.example/t%20h.jpg?sig=a%2Bb' }),
    )
  })

  it('validates title and URL, trimming before submitting', () => {
    const { onCreated } = renderForm()

    // Empty title.
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))
    expect(screen.getByRole('alert').textContent).toContain('Title is required')
    expect(onCreated).not.toHaveBeenCalled()

    // Title given, URL empty.
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My Video' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))
    expect(screen.getByRole('alert').textContent).toContain('Video URL is required')
    expect(onCreated).not.toHaveBeenCalled()

    // Both given with stray whitespace — trimmed on the way out.
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  My Video  ' } })
    fireEvent.change(screen.getByLabelText('Video URL'), { target: { value: '  https://v.example/w  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to draft' }))

    expect(onCreated).toHaveBeenCalledWith({
      title: 'My Video',
      url: 'https://v.example/w',
      thumbnail: '',
    })
  })

  it('closes on Cancel, Escape and overlay click, but not inner clicks', () => {
    const a = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(a.onClose).toHaveBeenCalledTimes(1)
    cleanup()

    const b = renderForm()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(b.onClose).toHaveBeenCalledTimes(1)
    cleanup()

    const c = renderForm()
    fireEvent.click(screen.getByRole('dialog'))
    expect(c.onClose).toHaveBeenCalledTimes(1)
    cleanup()

    const d = renderForm()
    fireEvent.click(screen.getByRole('heading', { name: 'Add new video' }))
    expect(d.onClose).not.toHaveBeenCalled()
  })
})