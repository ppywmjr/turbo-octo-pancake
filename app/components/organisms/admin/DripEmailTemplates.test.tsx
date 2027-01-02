// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

import DripEmailTemplates from '@/app/components/organisms/admin/DripEmailTemplates'
import type { DripEmailTemplateEntry } from '@/app/types/admin'

const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderSection(options: {
  dayCount?: number
  templates?: DripEmailTemplateEntry[]
} = {}) {
  const { dayCount = 3, templates = [] } = options
  return render(
    <DripEmailTemplates courseId={COURSE_ID} dayCount={dayCount} templates={templates} />,
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('DripEmailTemplates', () => {
  it('renders one row per release day', () => {
    renderSection({ dayCount: 3 })

    expect(screen.getByText('Day 1')).toBeTruthy()
    expect(screen.getByText('Day 2')).toBeTruthy()
    expect(screen.getByText('Day 3')).toBeTruthy()
  })

  it('shows a helpful message when the course has no days yet', () => {
    renderSection({ dayCount: 0 })

    expect(screen.getByText(/no videos yet/i)).toBeTruthy()
  })

  it('prefills saved template ids and only enables Clear for them', () => {
    renderSection({
      templates: [{ dayIndex: 1, resendTemplateId: 'tmpl_day2' }],
    })

    const day2Input = screen.getByLabelText(
      'Resend template id for day 2',
    ) as HTMLInputElement
    expect(day2Input.value).toBe('tmpl_day2')
    // Clear enabled where a template is saved, disabled elsewhere.
    const clearButtons = screen
      .getAllByText('Clear')
      .map((el) => el as HTMLButtonElement)
    expect(clearButtons[0].disabled).toBe(true)
    expect(clearButtons[1].disabled).toBe(false)
    expect(clearButtons[2].disabled).toBe(true)
  })

  it('keeps Save disabled until the id changes', () => {
    renderSection({
      templates: [{ dayIndex: 0, resendTemplateId: 'tmpl_day1' }],
    })

    const saveButton = screen.getAllByText('Save')[0] as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Resend template id for day 1'), {
      target: { value: 'tmpl_day1_v2' },
    })
    expect((screen.getAllByText('Save')[0] as HTMLButtonElement).disabled).toBe(false)
  })

  it('PUTs the trimmed template id on Save and confirms', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { dayIndex: 0, resendTemplateId: 'tmpl_day1' },
      }),
    )
    renderSection({ dayCount: 2 })

    fireEvent.change(screen.getByLabelText('Resend template id for day 1'), {
      target: { value: '  tmpl_day1  ' },
    })
    fireEvent.click(screen.getAllByText('Save')[0])

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`/api/admin/courses/${COURSE_ID}/drip-templates/0`)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({ resendTemplateId: 'tmpl_day1' })

    expect(await screen.findByText('Saved.')).toBeTruthy()
    // Saved: Save disables again, Clear becomes available.
    expect((screen.getAllByText('Save')[0] as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getAllByText('Clear')[0] as HTMLButtonElement).disabled).toBe(false)
  })

  it('DELETEs on Clear and reports the fallback to the default email', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    renderSection({
      templates: [{ dayIndex: 0, resendTemplateId: 'tmpl_day1' }],
      dayCount: 1,
    })

    fireEvent.click(screen.getByText('Clear'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`/api/admin/courses/${COURSE_ID}/drip-templates/0`)
    expect(init.method).toBe('DELETE')

    expect(
      await screen.findByText(/Cleared — this day uses the default email/),
    ).toBeTruthy()
    expect(
      (screen.getByLabelText('Resend template id for day 1') as HTMLInputElement).value,
    ).toBe('')
    // Nothing left to clear.
    expect((screen.getByText('Clear') as HTMLButtonElement).disabled).toBe(true)
  })

  it('surfaces a backend error on a failed save', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(500, { success: false, error: 'Course not found' }),
    )
    renderSection({ dayCount: 1 })

    fireEvent.change(screen.getByLabelText('Resend template id for day 1'), {
      target: { value: 'tmpl_x' },
    })
    fireEvent.click(screen.getAllByText('Save')[0])

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Course not found')
  })

  it('falls back to the status-code message when a failed save returns no JSON error', async () => {
    const fetchMock = vi.mocked(fetch)
    // A non-JSON error body: res.json() rejects, the catch yields null, and
    // the generic `Request failed (<status>)` message is shown.
    fetchMock.mockResolvedValue(
      new Response('<html>oops</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    renderSection({ dayCount: 1 })

    fireEvent.change(screen.getByLabelText('Resend template id for day 1'), {
      target: { value: 'tmpl_x' },
    })
    fireEvent.click(screen.getAllByText('Save')[0])

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Request failed (502)')
  })

  it('surfaces a backend error on a failed clear', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(500, { success: false, error: 'Template store unavailable' }),
    )
    renderSection({
      templates: [{ dayIndex: 0, resendTemplateId: 'tmpl_day1' }],
      dayCount: 1,
    })

    fireEvent.click(screen.getByText('Clear'))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Template store unavailable')
    // The failed clear leaves the template in place and Clear available.
    expect(
      (screen.getByLabelText('Resend template id for day 1') as HTMLInputElement).value,
    ).toBe('tmpl_day1')
    expect((screen.getByText('Clear') as HTMLButtonElement).disabled).toBe(false)
  })

  it('falls back to the status-code message when a failed clear returns no JSON error', async () => {
    const fetchMock = vi.mocked(fetch)
    // Non-JSON error body: res.json() rejects, the catch yields null, and
    // the generic `Request failed (<status>)` message is shown.
    fetchMock.mockResolvedValue(
      new Response('gateway exploded', {
        status: 500,
        headers: { 'Content-Type': 'text/plain' },
      }),
    )
    renderSection({
      templates: [{ dayIndex: 0, resendTemplateId: 'tmpl_day1' }],
      dayCount: 1,
    })

    fireEvent.click(screen.getByText('Clear'))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Request failed (500)')
  })

  it('treats a 404 from Clear as already-cleared (success, not an error)', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(404, { success: false, error: 'No template configured for that day' }),
    )
    renderSection({
      templates: [{ dayIndex: 0, resendTemplateId: 'tmpl_day1' }],
      dayCount: 1,
    })

    fireEvent.click(screen.getByText('Clear'))

    expect(
      await screen.findByText(/Cleared — this day uses the default email/),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})