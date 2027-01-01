import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))
vi.mock('@/app/lib/serverFetch', () => ({
  serverFetch: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { serverFetch } from '@/app/lib/serverFetch'
import { requireAdminSession, adminFetch, adminProxy, httpUrlSchema, emptyOrHttpUrlSchema } from '@/app/lib/adminBff'

const BACKEND = 'http://localhost:3011'

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

function meResponse(superAdmin: boolean | null) {
  // null simulates a non-ok /me response.
  if (superAdmin === null) {
    return new Response(JSON.stringify({ success: false }), { status: 500 })
  }
  return new Response(JSON.stringify({ success: true, data: { superAdmin } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Route serverFetch: /me answers the gate check, /admin/* the proxied call. */
function stubServerFetch(options: { superAdmin?: boolean | null; meThrows?: boolean } = {}) {
  const { superAdmin = true, meThrows = false } = options
  const fetchMock = vi.fn(async (url: string | URL) => {
    const urlString = String(url)
    if (urlString.endsWith('/me')) {
      if (meThrows) throw new Error('network down')
      return meResponse(superAdmin)
    }
    return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.mocked(serverFetch).mockImplementation(fetchMock as never)
  return fetchMock
}

describe('app/lib/adminBff', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.SUBSCRIPTION_MANAGEMENT_URL = BACKEND
    signIn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalEnv === undefined) {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
    } else {
      process.env.SUBSCRIPTION_MANAGEMENT_URL = originalEnv
    }
  })

  describe('requireAdminSession', () => {
    it('returns 401 when there is no token', async () => {
      signIn(null)
      expect(await requireAdminSession()).toEqual({
        kind: 'error',
        status: 401,
        error: 'Unauthorized',
      })
    })

    it('returns 503 when the backend URL is not configured', async () => {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
      expect(await requireAdminSession()).toEqual({
        kind: 'error',
        status: 503,
        error: 'Service unavailable',
      })
    })

    it('returns 403 for a non-admin', async () => {
      stubServerFetch({ superAdmin: false })
      expect(await requireAdminSession()).toEqual({
        kind: 'error',
        status: 403,
        error: 'Forbidden',
      })
    })

    it('returns 403 when /me responds non-ok', async () => {
      stubServerFetch({ superAdmin: null })
      expect(await requireAdminSession()).toMatchObject({ kind: 'error', status: 403 })
    })

    it('returns 403 when /me throws (network failure)', async () => {
      stubServerFetch({ meThrows: true })
      expect(await requireAdminSession()).toMatchObject({ kind: 'error', status: 403 })
    })

    it('returns the token for a super admin', async () => {
      const fetchMock = stubServerFetch()
      expect(await requireAdminSession()).toEqual({ kind: 'ok', token: 'test-jwt' })

      // The /me gate check carries the bearer token, JSON accept header
      // and no-store caching.
      const meCall = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/me'))
      const [, init] = (meCall ?? []) as unknown as [string, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer test-jwt')
      expect(headers.Accept).toBe('application/json')
      expect(init.cache).toBe('no-store')
    })

    it('still 403s when /me responds non-ok even if the body claims admin', async () => {
      // A 500 from /me must never be trusted, whatever the body says.
      vi.mocked(serverFetch).mockImplementation((async (url: string | URL) => {
        if (String(url).endsWith('/me')) {
          return new Response(JSON.stringify({ data: { superAdmin: true } }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response('{}', { status: 200 })
      }) as never)

      expect(await requireAdminSession()).toMatchObject({ kind: 'error', status: 403 })
    })
  })

  describe('adminFetch', () => {
    it('prefixes /admin and forwards method, headers and JSON body', async () => {
      stubServerFetch()

      await adminFetch('test-jwt', 'POST', '/courses/c1/videos', { videoId: 'v1' })

      const [url, init] = vi.mocked(serverFetch).mock.calls[0] as unknown as [
        string,
        RequestInit,
      ]
      expect(url).toBe(`${BACKEND}/admin/courses/c1/videos`)
      expect(init.method).toBe('POST')
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-jwt')
      expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
      expect((init.headers as Record<string, string>).Accept).toBe('application/json')
      expect(init.cache).toBe('no-store')
      expect(init.body).toBe(JSON.stringify({ videoId: 'v1' }))
    })

    it('omits the body for GET-style calls', async () => {
      stubServerFetch()

      await adminFetch('test-jwt', 'GET', '/videos')

      const [, init] = vi.mocked(serverFetch).mock.calls[0] as unknown as [string, RequestInit]
      expect(init.body).toBeUndefined()
      expect(init.method).toBe('GET')
    })
  })

  describe('http URL schemas', () => {
    it.each(['https://a.example/v', 'http://a.example', 'https://a.example/x?y=1#z'])(
      'accepts %s',
      (url) => {
        expect(httpUrlSchema.safeParse(url).success).toBe(true)
        expect(emptyOrHttpUrlSchema.safeParse(url).success).toBe(true)
      },
    )

    it.each([
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://a.example/f',
      'not a url',
      '',
    ])('rejects %s as a required url', (url) => {
      expect(httpUrlSchema.safeParse(url).success).toBe(false)
    })

    it('allows an empty value only for the optional/thumbnail schema', () => {
      expect(emptyOrHttpUrlSchema.safeParse('').success).toBe(true)
      expect(httpUrlSchema.safeParse('').success).toBe(false)
    })

    it('enforces the 2000-character limit', () => {
      const maxUrl = 'https://u.example/' + 'u'.repeat(2000 - 18)
      expect(maxUrl).toHaveLength(2000)
      expect(httpUrlSchema.safeParse(maxUrl).success).toBe(true)
      expect(httpUrlSchema.safeParse(maxUrl + 'u').success).toBe(false)
      expect(emptyOrHttpUrlSchema.safeParse(maxUrl + 'u').success).toBe(false)
    })
  })

  describe('adminProxy', () => {
    it('surfaces gate errors without proxying', async () => {
      signIn(null)
      const fetchMock = stubServerFetch()

      const result = await adminProxy('GET', '/videos')

      expect(result).toEqual({ kind: 'error', status: 401, error: 'Unauthorized' })
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('proxies the call and returns the backend response', async () => {
      const fetchMock = stubServerFetch()

      const result = await adminProxy('PUT', '/courses/c1/video-order', { videoIds: ['v1'] })

      expect(result.kind).toBe('proxied')
      if (result.kind !== 'proxied') return
      expect(result.response.status).toBe(201)
      // Two calls: the /me gate check plus the proxied request.
      expect(fetchMock).toHaveBeenCalledTimes(2)
      const proxiedUrl = String(fetchMock.mock.calls[1][0])
      expect(proxiedUrl).toBe(`${BACKEND}/admin/courses/c1/video-order`)
    })
  })
})