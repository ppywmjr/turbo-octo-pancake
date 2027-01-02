// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

import type { AdminCourse } from '@/app/types/admin'
import CourseDetailsForm from '@/app/components/organisms/admin/CourseDetailsForm'

const COURSE: AdminCourse = {
  id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  title: 'Original Title',
  description: 'Original description',
  thumbnail: 'https://example.com/t.jpg',
  sortOrder: 2,
  isFree: false,
  isPublished: true,
  videoCount: 1,
  teaserVideo: null,
  plans: [],
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderForm(course: AdminCourse = COURSE) {
  return render(<CourseDetailsForm course={course} />)
}

function titleInput() {
  return screen.getByLabelText('Course title') as HTMLInputElement
}

describe('CourseDetailsForm', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('renders the current course values and starts clean', () => {
    renderForm()

    expect(titleInput().value).toBe('Original Title')
    expect((screen.getByLabelText('Course description') as HTMLTextAreaElement).value).toBe('Original description')
    expect((screen.getByLabelText('Course sort order') as HTMLInputElement).value).toBe('2')
    expect((screen.getByLabelText('Published') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('button', { name: /Save details|Saved/ }).hasAttribute('disabled')).toBe(true)
  })

  it('edits are draft-local until Save: only changed fields are PATCHed', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: COURSE }))
    vi.stubGlobal('fetch', fetchMock)
    renderForm()

    fireEvent.change(titleInput(), { target: { value: '  Renamed  ' } })
    expect(screen.getByRole('button', { name: 'Save details' }).hasAttribute('disabled')).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`/api/admin/courses/${COURSE.id}`)
    expect(init.method).toBe('PATCH')
    // Only the title changed — description/thumbnail/sortOrder/flags are untouched.
    expect(JSON.parse(init.body as string)).toEqual({ title: 'Renamed' })
  })

  it('shows a success notice, adopts the saved state, and refreshes the page', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: COURSE }))
    vi.stubGlobal('fetch', fetchMock)
    renderForm()

    fireEvent.change(titleInput(), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    await waitFor(() => {
      expect(screen.getByText('Course details saved.')).toBeDefined()
    })
    // Back to clean: the Saved button is disabled again.
    expect(screen.getByRole('button', { name: 'Saved' }).hasAttribute('disabled')).toBe(true)
    expect(refreshMock).toHaveBeenCalled()
  })

  it('shows the backend error message when the PATCH fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(403, { error: 'Forbidden' })))
    renderForm()

    fireEvent.change(titleInput(), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Forbidden')
    })
  })

  it('Discard reverts local edits without any request', () => {
    renderForm()

    fireEvent.change(titleInput(), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    expect(titleInput().value).toBe('Original Title')
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Saved' }).hasAttribute('disabled')).toBe(true)
  })

  it('validates an empty title without calling fetch', () => {
    renderForm()

    fireEvent.change(titleInput(), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    expect(screen.getByRole('alert').textContent).toContain('Title is required')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects a non-http(s) thumbnail URL', () => {
    renderForm()

    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), {
      target: { value: 'javascript:alert(1)' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses to clear an existing thumbnail (backend cannot clear it)', () => {
    renderForm()

    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    expect(screen.getByRole('alert').textContent).toContain('cannot be cleared')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an unparseable thumbnail URL', () => {
    // A malformed stored thumbnail reaches the form via the course prop (the
    // url input itself sanitises typed values), exercising the sanitiser's
    // parse-failure branch.
    renderForm({ ...COURSE, thumbnail: 'not a url' })

    // Make the form dirty so Save is enabled, then hit the thumbnail check.
    fireEvent.change(titleInput(), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an empty sort order', () => {
    renderForm()

    fireEvent.change(screen.getByLabelText('Course sort order'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    expect(screen.getByRole('alert').textContent).toContain('whole number')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows a generic error when the failure body is unparseable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status: 500 })))
    renderForm()

    fireEvent.change(titleInput(), { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Request failed (500)')
    })
  })

  it('sends every changed field in one PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: COURSE }))
    vi.stubGlobal('fetch', fetchMock)
    renderForm()

    fireEvent.change(titleInput(), { target: { value: 'New Title' } })
    fireEvent.change(screen.getByLabelText('Course description'), {
      target: { value: 'New description' },
    })
    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), {
      target: { value: 'https://example.com/new.jpg' },
    })
    fireEvent.change(screen.getByLabelText('Course sort order'), { target: { value: '7' } })
    fireEvent.click(screen.getByLabelText('Free course'))

    fireEvent.click(screen.getByRole('button', { name: 'Save details' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'New Title',
      description: 'New description',
      thumbnail: 'https://example.com/new.jpg',
      sortOrder: 7,
      isFree: true,
    })
  })

  describe('publish confirmation (D5)', () => {
    it('asks for confirmation before a draft course is published', () => {
      const draftCourse: AdminCourse = { ...COURSE, isPublished: false }
      renderForm(draftCourse)

      const published = screen.getByLabelText('Published') as HTMLInputElement
      expect(published.checked).toBe(false)

      fireEvent.click(published)

      // Not applied yet — a confirm step is showing.
      expect((screen.getByLabelText('Published') as HTMLInputElement).checked).toBe(false)
      expect(screen.getByText(/Publish this course\?/)).toBeDefined()
      // Still clean until confirmed.
      expect(screen.getByRole('button', { name: 'Saved' }).hasAttribute('disabled')).toBe(true)
    })

    it('Confirm accepts the publish into the draft; Save then sends isPublished', async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: COURSE }))
      vi.stubGlobal('fetch', fetchMock)
      const draftCourse: AdminCourse = { ...COURSE, isPublished: false }
      renderForm(draftCourse)

      fireEvent.click(screen.getByLabelText('Published'))
      fireEvent.click(screen.getByRole('button', { name: 'Publish' }))

      expect((screen.getByLabelText('Published') as HTMLInputElement).checked).toBe(true)
      expect(screen.getByRole('button', { name: 'Save details' }).hasAttribute('disabled')).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: 'Save details' }))
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
      expect(JSON.parse(init.body as string)).toEqual({ isPublished: true })
    })

    it('Cancel leaves the course unpublished', () => {
      const draftCourse: AdminCourse = { ...COURSE, isPublished: false }
      renderForm(draftCourse)

      fireEvent.click(screen.getByLabelText('Published'))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      expect((screen.getByLabelText('Published') as HTMLInputElement).checked).toBe(false)
      expect(screen.getByRole('button', { name: 'Saved' }).hasAttribute('disabled')).toBe(true)
    })

    it('unpublishing needs no confirmation', () => {
      renderForm() // published course

      fireEvent.click(screen.getByLabelText('Published'))

      expect(screen.queryByText(/Publish this course\?/)).toBeNull()
      expect((screen.getByLabelText('Published') as HTMLInputElement).checked).toBe(false)
      expect(screen.getByRole('button', { name: 'Save details' }).hasAttribute('disabled')).toBe(false)
    })
  })
})