// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

import CourseCreateForm from '@/app/components/organisms/admin/CourseCreateForm'

const NEW_COURSE_ID = '9eb85f64-5717-4562-b3fc-2c963f66feed'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function titleInput() {
  return screen.getByLabelText('Course title') as HTMLInputElement
}

describe('CourseCreateForm', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('renders an empty clean form with the Unlisted switch disabled', () => {
    render(<CourseCreateForm />)

    expect(titleInput().value).toBe('')
    expect((screen.getByLabelText('Course sort order') as HTMLInputElement).value).toBe('0')
    const unlisted = screen.getByLabelText('Unlisted') as HTMLInputElement
    expect(unlisted.hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/Publish the course first/)).toBeDefined()
  })

  it('validates an empty title without calling fetch', () => {
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    expect(screen.getByRole('alert').textContent).toContain('Title is required')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects a non-http(s) thumbnail URL', () => {
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), {
      target: { value: 'javascript:alert(1)' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an empty sort order', () => {
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.change(screen.getByLabelText('Course sort order'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    expect(screen.getByRole('alert').textContent).toContain('whole number')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('POSTs the full field set and navigates to the new course page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { success: true, data: { id: NEW_COURSE_ID } }))
    vi.stubGlobal('fetch', fetchMock)
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: '  New Course  ' } })
    fireEvent.change(screen.getByLabelText('Course description'), { target: { value: 'Desc' } })
    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), {
      target: { value: 'https://example.com/t.jpg' },
    })
    fireEvent.change(screen.getByLabelText('Course sort order'), { target: { value: '4' } })
    fireEvent.click(screen.getByLabelText('Published'))
    fireEvent.click(screen.getByLabelText('Free course'))

    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/admin/courses')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'New Course',
      description: 'Desc',
      thumbnail: 'https://example.com/t.jpg',
      sortOrder: 4,
      isPublished: true,
      isFree: true,
      isUnlisted: false,
    })
    expect(pushMock).toHaveBeenCalledWith(`/admin/courses/${NEW_COURSE_ID}`)
  })

  it('omits an empty thumbnail from the payload', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { success: true, data: { id: NEW_COURSE_ID } }))
    vi.stubGlobal('fetch', fetchMock)
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const body = JSON.parse(init.body as string) as Record<string, unknown>
    expect(body).not.toHaveProperty('thumbnail')
  })

  it('enables Unlisted only once Published is checked, and clears it on unpublish', () => {
    render(<CourseCreateForm />)

    const published = screen.getByLabelText('Published') as HTMLInputElement
    const unlisted = screen.getByLabelText('Unlisted') as HTMLInputElement

    fireEvent.click(published)
    expect(unlisted.hasAttribute('disabled')).toBe(false)

    fireEvent.click(unlisted)
    expect(unlisted.checked).toBe(true)

    // Unpublishing clears the unlisted flag in the same step (D6 guard).
    fireEvent.click(published)
    expect(unlisted.checked).toBe(false)
    expect(unlisted.hasAttribute('disabled')).toBe(true)
  })

  it('creates a published unlisted course in one go', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { success: true, data: { id: NEW_COURSE_ID } }))
    vi.stubGlobal('fetch', fetchMock)
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'Hidden Gem' } })
    fireEvent.click(screen.getByLabelText('Published'))
    fireEvent.click(screen.getByLabelText('Unlisted'))
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toMatchObject({ isPublished: true, isUnlisted: true })
  })

  it('rejects an unparseable thumbnail URL', () => {
    // The url input itself sanitises typed values, but a malformed value set
    // programmatically still exercises safeHttpUrl's parse-failure branch.
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.change(screen.getByLabelText('Course thumbnail URL'), { target: { value: 'not a url' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    expect(screen.getByRole('alert').textContent).toContain('http:// or https://')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows a generic error when the failure body is unparseable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status: 500 })))
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Request failed (500)')
    })
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('errors when a 201 response carries no new course id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(201, { success: true })))
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('did not return the new course id')
    })
    expect(pushMock).not.toHaveBeenCalled()
    // The button is usable again after the failure.
    expect(screen.getByRole('button', { name: 'Create course' }).hasAttribute('disabled')).toBe(false)
  })

  it('shows the backend error message and stays on the page when the POST fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(403, { error: 'Forbidden' })))
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Forbidden')
    })
    expect(pushMock).not.toHaveBeenCalled()
    // The button is usable again after the failure.
    expect(screen.getByRole('button', { name: 'Create course' }).hasAttribute('disabled')).toBe(false)
  })

  it('shows a generic error when the failure is not an Error', async () => {
    // A non-Error rejection (e.g. a string) must not crash the form.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('boom'))
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Could not create the course')
    })
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('Discard resets the form', () => {
    render(<CourseCreateForm />)

    fireEvent.change(titleInput(), { target: { value: 'New Course' } })
    fireEvent.change(screen.getByLabelText('Course description'), { target: { value: 'Desc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    expect(titleInput().value).toBe('')
    expect((screen.getByLabelText('Course description') as HTMLTextAreaElement).value).toBe('')
    expect(fetch).not.toHaveBeenCalled()
  })
})