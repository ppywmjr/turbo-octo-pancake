// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}))

import ActivateCodeButton from '@/app/components/molecules/ActivateCodeButton'

function mockFetchResponse(status: number, body: Record<string, unknown> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }
}

describe('ActivateCodeButton', () => {
  let unhandledRejectionHandler: (arg: unknown) => void

  beforeEach(() => {
    unhandledRejectionHandler = () => {}
    process.on('unhandledRejection', unhandledRejectionHandler)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    delete (globalThis as { fetch: typeof window.fetch | undefined }).fetch
    process.off('unhandledRejection', unhandledRejectionHandler)
  })

  it('renders the "Have a code?" button', () => {
    render(<ActivateCodeButton />)

    expect(screen.getByRole('button', { name: /have a code/i })).toBeTruthy()
  })

  it('opens the activation modal when clicked', async () => {
    render(<ActivateCodeButton />)

    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('closes the activation modal when Cancel is clicked', async () => {
    render(<ActivateCodeButton />)

    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))
    expect(await screen.findByRole('dialog')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('submits the activation code to the BFF route', async () => {
    const mockFetch = vi.fn().mockResolvedValue(mockFetchResponse(204))
    vi.stubGlobal('fetch', mockFetch)

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'CODE-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/me/subscriptions',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ activationCode: 'CODE-123' }),
        }),
      )
    })
  })

  it('refreshes the page on successful activation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockFetchResponse(204)))

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'CODE-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled()
    })
  })

  it('shows a message on 409 (already subscribed) without refreshing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockFetchResponse(409)))

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'CODE-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    expect(
      await screen.findByText(/you already have a subscription/i),
    ).toBeTruthy()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('shows an error for an invalid activation code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockFetchResponse(400, { error: 'Invalid activation code' })),
    )

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'WRONG' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    expect(
      await screen.findByText(/the activation code you entered is incorrect/i),
    ).toBeTruthy()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('shows a generic error for other failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockFetchResponse(503, { error: 'Service error' })),
    )

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'CODE-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    expect(
      await screen.findByText(/something went wrong, please try again later/i),
    ).toBeTruthy()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('shows a generic error when the error response body is not valid JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => {
          throw new Error('Unexpected token < in JSON')
        },
      }),
    )

    render(<ActivateCodeButton />)
    fireEvent.click(screen.getByRole('button', { name: /have a code/i }))

    const input = await screen.findByLabelText('Code')
    fireEvent.change(input, { target: { value: 'CODE-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

    expect(
      await screen.findByText(/something went wrong, please try again later/i),
    ).toBeTruthy()
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
