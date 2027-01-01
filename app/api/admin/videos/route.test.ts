import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { GET, POST } from '@/app/api/admin/videos/route'

const BACKEND = 'http://localhost:3011'

function makeGetRequest(query = '') {
  return new NextRequest(`http://localhost/api/admin/videos${query}`)
}

function makePostRequest(body: unknown) {
  return new Request('http://localhost/api/admin/videos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

/** /me answers the admin gate; /admin/* records and answers the proxied call. */
function stubBackend(options: { superAdmin?: boolean; status?: number; body?: unknown } = {}) {
  const { superAdmin = true, status = 200, body = { success: true, data: [{ id: 'v1' }] } } = options
  const calls: Array<{ method: string; url: string; body?: unknown }> = []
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
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    })
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('GET /api/admin/videos', () => {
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

  it('forwards known query params and drops unknown ones', async () => {
    const { calls } = stubBackend()

    const res = await GET(makeGetRequest('?search=alpha&detached=true&limit=5&offset=10&bogus=x'))

    expect(res.status).toBe(200)
    expect(calls).toHaveLength(1)
    expect(calls[0].method).toBe('GET')
    const url = new URL(calls[0].url)
    expect(url.pathname).toBe('/admin/videos')
    expect(url.searchParams.get('search')).toBe('alpha')
    expect(url.searchParams.get('detached')).toBe('true')
    expect(url.searchParams.get('limit')).toBe('5')
    expect(url.searchParams.get('offset')).toBe('10')
    expect(url.searchParams.get('bogus')).toBeNull()
  })

  it('passes the backend body and status through', async () => {
    stubBackend({ status: 200, body: { success: true, data: [], pagination: { total: 0 } } })

    const res = await GET(makeGetRequest())
    const json = (await res.json()) as { success: boolean; pagination: { total: number } }

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('application/json')
    expect(json.success).toBe(true)
    expect(json.pagination.total).toBe(0)
  })

  it('proxies a query-less request without a query string', async () => {
    const { calls } = stubBackend()

    const res = await GET(makeGetRequest())

    expect(res.status).toBe(200)
    // No params given: the proxied URL must carry no query at all — a mutant
    // that forwards absent params would produce ?search=null&…
    expect(calls[0].url).toBe(`${BACKEND}/admin/videos`)
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await GET(makeGetRequest())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await GET(makeGetRequest())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})

describe('POST /api/admin/videos', () => {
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

  it('creates a video and passes the backend response through', async () => {
    const { calls } = stubBackend({
      status: 201,
      body: { success: true, data: { id: 'v9', title: 'New' } },
    })

    const res = await POST(makePostRequest({ title: 'New', url: 'https://n.example' }))
    const json = (await res.json()) as { data: { id: string } }

    expect(res.status).toBe(201)
    expect(json.data.id).toBe('v9')
    expect(calls[0].method).toBe('POST')
    expect(calls[0].url).toBe(`${BACKEND}/admin/videos`)
    expect(calls[0].body).toEqual({ title: 'New', url: 'https://n.example' })
  })

  it('accepts a thumbnail', async () => {
    const { calls } = stubBackend({ status: 201 })

    const res = await POST(
      makePostRequest({ title: 'New', url: 'https://n.example', thumbnail: 'https://t.example' }),
    )

    expect(res.status).toBe(201)
    expect(calls[0].body).toEqual({
      title: 'New',
      url: 'https://n.example',
      thumbnail: 'https://t.example',
    })
  })

  it.each([
    ['missing title', { url: 'https://n.example' }],
    ['missing url', { title: 'New' }],
    ['empty title', { title: '', url: 'https://n.example' }],
    ['empty url', { title: 'New', url: '' }],
    ['javascript url', { title: 'New', url: 'javascript:alert(1)' }],
    ['data url', { title: 'New', url: 'data:text/html,<script>alert(1)</script>' }],
  ])('returns 400 Invalid input for %s', async (_name, body) => {
    stubBackend()

    const res = await POST(makePostRequest(body))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('accepts title and url at their length boundaries', async () => {
    stubBackend({ status: 201 })

    const res = await POST(
      makePostRequest({
        title: 't'.repeat(200),
        // Exactly 2000 chars, and a valid http(s) URL.
        url: 'https://u.example/' + 'u'.repeat(1982),
        thumbnail: 'https://t.example/' + 'x'.repeat(1982),
      }),
    )

    expect(res.status).toBe(201)
  })

  it('returns 400 when title exceeds 200 characters', async () => {
    stubBackend()

    const res = await POST(makePostRequest({ title: 't'.repeat(201), url: 'https://n.example' }))
    expect(res.status).toBe(400)
  })

  it('returns 400 when url exceeds 2000 characters', async () => {
    stubBackend()

    const res = await POST(makePostRequest({ title: 'New', url: 'u'.repeat(2001) }))
    expect(res.status).toBe(400)
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const res = await POST(makePostRequest('not-json{'))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await POST(makePostRequest({ title: 'New', url: 'https://n.example' }))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await POST(makePostRequest({ title: 'New', url: 'https://n.example' }))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  it('returns 503 when the backend URL is not configured', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const res = await POST(makePostRequest({ title: 'New', url: 'https://n.example' }))
    expect(res.status).toBe(503)
  })
})