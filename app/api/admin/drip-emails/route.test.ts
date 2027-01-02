import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { POST } from '@/app/api/admin/drip-emails/route'

const BACKEND = 'http://localhost:3011'

const RUN_RESULT = {
  success: true,
  data: { sent: 3, failed: 0, skipped: 9, dryRun: false, courses: 1, subscriptions: 4 },
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

function stubBackend(options: {
  superAdmin?: boolean
  status?: number
  body?: unknown
  rawBody?: string
} = {}) {
  const { superAdmin = true, status = 200, body = RUN_RESULT, rawBody } = options
  const calls: Array<{ method: string; url: string; headers?: Record<string, string> }> = []
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const urlString = String(url)
    if (urlString.endsWith('/me')) {
      return new Response(JSON.stringify({ success: true, data: { superAdmin } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    calls.push({
      method: init?.method ?? 'GET',
      url: urlString,
      headers: init?.headers as Record<string, string> | undefined,
    })
    if (rawBody !== undefined) {
      return new Response(rawBody, {
        status,
        headers: { 'Content-Type': 'text/plain' },
      })
    }
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('POST /api/admin/drip-emails', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL

  beforeEach(() => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = BACKEND
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
    signIn()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (originalEnv === undefined) {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
    } else {
      process.env.SUBSCRIPTION_MANAGEMENT_URL = originalEnv
    }
  })

  it('triggers the backend pass with the internal API key and passes the result through', async () => {
    const { calls } = stubBackend()

    const res = await POST()
    const json = (await res.json()) as typeof RUN_RESULT

    expect(res.status).toBe(200)
    expect(json.data.sent).toBe(3)
    expect(calls[0].method).toBe('POST')
    expect(calls[0].url).toBe(`${BACKEND}/internal/drip/emails`)
    // serverFetch adds the internal key — that is the backend's auth here.
    expect(calls[0].headers?.['x-internal-api-key']).toBe('test-internal-secret')
    expect(calls[0].headers?.Accept).toBe('application/json')
  })

  it('returns 401 without a session', async () => {
    signIn(null)
    stubBackend()

    const res = await POST()

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a signed-in non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await POST()

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  it('passes through a backend failure', async () => {
    stubBackend({ status: 500, body: { success: false, error: 'Drip email run failed' } })

    const res = await POST()

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ success: false, error: 'Drip email run failed' })
  })

  it('maps a non-JSON backend response to 502', async () => {
    stubBackend({ rawBody: '<html>gateway timeout</html>' })

    const res = await POST()

    expect(res.status).toBe(502)
    expect((await res.json()) as { error: string }).toMatchObject({
      error: 'Drip email run failed (200)',
    })
  })

  it('keeps the backend status when a non-JSON failure is 5xx', async () => {
    stubBackend({ status: 500, rawBody: 'internal error' })

    const res = await POST()

    expect(res.status).toBe(500)
    expect((await res.json()) as { error: string }).toMatchObject({
      error: 'Drip email run failed (500)',
    })
  })

  it('keeps a 400 backend status on a non-JSON body (boundary: >= 400)', async () => {
    stubBackend({ status: 400, rawBody: 'bad request' })

    const res = await POST()

    expect(res.status).toBe(400)
  })
})