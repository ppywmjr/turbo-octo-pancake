// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

import RunDripEmailsButton from '@/app/components/organisms/admin/RunDripEmailsButton'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const RUN_RESULT = {
  success: true,
  data: { sent: 3, failed: 0, skipped: 9, dryRun: false, courses: 1, subscriptions: 4 },
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('RunDripEmailsButton', () => {
  it('asks for confirmation before triggering anything', () => {
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))

    expect(
      screen.getByText(/Email every drip subscriber about videos released since the last run\?/),
    ).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('Cancel dismisses the confirm step without a request', () => {
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))
    fireEvent.click(screen.getByText('Cancel'))

    expect(screen.getByText('Trigger daily video emails job now')).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('POSTs on Confirm and reports the run result', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(jsonResponse(200, RUN_RESULT))
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))
    fireEvent.click(screen.getByText('Confirm'))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/admin/drip-emails')
    expect(init.method).toBe('POST')

    expect(
      await screen.findByText('Run finished: 3 sent, 0 failed, 9 skipped (1 course, 4 subscriptions).'),
    ).toBeTruthy()
  })

  it('words the result as a dry run when the backend is in dry-run mode', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { sent: 5, failed: 0, skipped: 0, dryRun: true, courses: 2, subscriptions: 5 },
      }),
    )
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))
    fireEvent.click(screen.getByText('Confirm'))

    expect(
      await screen.findByText('Dry run — 5 emails would go out across 2 courses.'),
    ).toBeTruthy()
  })

  it('surfaces a backend error', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(
      jsonResponse(500, { success: false, error: 'Drip email run failed' }),
    )
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))
    fireEvent.click(screen.getByText('Confirm'))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Drip email run failed')
    // The trigger is available again after a failure.
    expect(screen.getByText('Trigger daily video emails job now')).toBeTruthy()
  })

  it('falls back to the status-code message when the failure carries no JSON error', async () => {
    const fetchMock = vi.mocked(fetch)
    // Non-JSON error body: res.json() rejects, the catch yields null, and
    // the generic `Request failed (<status>)` message is shown.
    fetchMock.mockResolvedValue(
      new Response('gateway exploded', {
        status: 500,
        headers: { 'Content-Type': 'text/plain' },
      }),
    )
    render(<RunDripEmailsButton />)

    fireEvent.click(screen.getByText('Trigger daily video emails job now'))
    fireEvent.click(screen.getByText('Confirm'))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Request failed (500)')
  })
})