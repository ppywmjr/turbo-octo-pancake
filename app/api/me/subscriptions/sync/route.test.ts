import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))
vi.mock('fs/promises', () => ({}))

import { auth } from '@clerk/nextjs/server'
import { POST } from '@/app/api/me/subscriptions/sync/route'

function makeRequest(body: unknown): NextRequest {
  return new Request('http://localhost/api/me/subscriptions/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Some tests pass a pre-serialised string to exercise malformed bodies.
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as NextRequest
}

describe('POST /api/me/subscriptions/sync', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue('test-jwt') } as never)
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (originalEnv === undefined) {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
    } else {
      process.env.SUBSCRIPTION_MANAGEMENT_URL = originalEnv
    }
    if (originalSecret === undefined) {
      delete process.env.INTERNAL_API_SECRET
    } else {
      process.env.INTERNAL_API_SECRET = originalSecret
    }
  })

  it('returns 401 when there is no auth token', async () => {
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue(null) } as never)

    const res = await POST(makeRequest({}))

    expect(res.status).toBe(401)
    const body = await res.json() as { error: string }
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 503 when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const res = await POST(makeRequest({}))

    expect(res.status).toBe(503)
    const body = await res.json() as { error: string }
    expect(body.error).toBe('Service unavailable')
  })

  it('calls POST /me/subscriptions/sync with the right URL, headers and empty body', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 200 }))

    const res = await POST(makeRequest({}))

    expect(fetch).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe('http://localhost:3011/me/subscriptions/sync')
    expect(calledInit.method).toBe('POST')
    expect((calledInit.headers as Record<string, string>)['Authorization']).toBe('Bearer test-jwt')
    expect((calledInit.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect((calledInit.headers as Record<string, string>)['Accept']).toBe('application/json')
    expect((calledInit.headers as Record<string, string>)['x-internal-api-key']).toBe('test-internal-secret')
    expect(JSON.parse(calledInit.body as string)).toEqual({})
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
  })

  it('forwards the Stripe session_id when present', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 200 }))

    const res = await POST(makeRequest({ session_id: 'cs_test_123' }))

    expect(res.status).toBe(200)
    const [, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(calledInit.body as string)).toEqual({ session_id: 'cs_test_123' })
  })

  it('drops a non-string session_id and sends an empty body', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 200 }))

    const res = await POST(makeRequest({ session_id: 12345 }))

    expect(res.status).toBe(200)
    const [, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(calledInit.body as string)).toEqual({})
  })

  it('tolerates a JSON null body', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 200 }))

    const res = await POST(makeRequest('null'))

    expect(res.status).toBe(200)
    const [, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(calledInit.body as string)).toEqual({})
  })

  it('tolerates a malformed JSON body', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 200 }))

    const res = await POST(makeRequest('{not-json'))

    expect(res.status).toBe(200)
    const [, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(calledInit.body as string)).toEqual({})
  })

  it('returns 502 "Sync failed" and logs when the backend errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('stripe said no', { status: 500 }),
    )

    const res = await POST(makeRequest({ session_id: 'cs_test_123' }))

    expect(res.status).toBe(502)
    const body = await res.json() as { error: string }
    expect(body.error).toBe('Sync failed')
    expect(errorSpy).toHaveBeenCalledWith(
      '[Subscription sync] backend error:',
      { status: 500, body: 'stripe said no' },
    )
  })

  it('returns 502 even when the failing backend response cannot be read', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    // A response whose body stream throws — text() rejects, the catch keeps ''.
    const brokenResponse = {
      ok: false,
      status: 502,
      text: () => Promise.reject(new Error('stream broken')),
    } as unknown as Response
    vi.mocked(fetch).mockResolvedValueOnce(brokenResponse)

    const res = await POST(makeRequest({}))

    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'Sync failed' })
    // The unreadable body must fall back to the empty string, not leak through.
    expect(errorSpy).toHaveBeenCalledWith('[Subscription sync] backend error:', {
      status: 502,
      body: '',
    })
  })
})