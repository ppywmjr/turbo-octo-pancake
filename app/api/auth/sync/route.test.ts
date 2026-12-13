import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
}))

import { auth, currentUser } from '@clerk/nextjs/server'
import { POST } from '@/app/api/auth/sync/route'

const MOCK_USER = {
  id: 'user_abc123',
  emailAddresses: [{ emailAddress: 'test@example.com' }],
}

describe('POST /api/auth/sync', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.spyOn(console, 'error').mockImplementation(() => { })

    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue('test-jwt') } as never)
    vi.mocked(currentUser).mockResolvedValue(MOCK_USER as never)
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

  it('returns 503 when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const res = await POST()

    expect(res.status).toBe(503)
    expect(res.headers.get('Content-Type')).toBe('application/json')
    const body = await res.json()
    expect(body.error).toBe('SUBSCRIPTION_MANAGEMENT_URL not configured')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns 401 when there is no auth token', async () => {
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue(null) } as never)

    const res = await POST()

    expect(res.status).toBe(401)
    expect(res.headers.get('Content-Type')).toBe('application/json')
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns 401 when there is no current user', async () => {
    vi.mocked(currentUser).mockResolvedValue(null)

    const res = await POST()

    expect(res.status).toBe(401)
    expect(res.headers.get('Content-Type')).toBe('application/json')
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('calls SUBSCRIPTION_MANAGEMENT_URL/signup with the correct payload and headers', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 202 }))

    await POST()

    expect(fetch).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe('http://localhost:3011/signup')
    expect(calledInit.method).toBe('POST')
    expect((calledInit.headers as Record<string, string>)['Authorization']).toBe('Bearer test-jwt')
    expect((calledInit.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect((calledInit.headers as Record<string, string>)['Accept']).toBe('application/json')
    expect((calledInit.headers as Record<string, string>)['x-internal-api-key']).toBe('test-internal-secret')
    expect(JSON.parse(calledInit.body as string)).toEqual({
      clerkUserId: 'user_abc123',
      email: 'test@example.com',
    })
  })

  it('returns 204 when the subscription service responds with 202', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 202 }))

    const res = await POST()

    expect(res.status).toBe(204)
    expect(console.error).not.toHaveBeenCalled()
  })

  it('still returns 204 but logs an error with the status code when subscription service returns a non-202 status', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 500 }))

    await POST()

    expect(console.error).toHaveBeenCalledWith(
      '[api/auth/sync] Subscription management returned unexpected status 500',
    )
  })

  it('uses empty string for email when user has no email addresses', async () => {
    vi.mocked(currentUser).mockResolvedValue({ ...MOCK_USER, emailAddresses: [] } as never)
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 202 }))

    await POST()

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)
    expect(body.email).toBe('')
  })
})
