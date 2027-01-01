import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { PATCH } from '@/app/api/admin/videos/[id]/route'

const BACKEND = 'http://localhost:3011'
const VIDEO_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(body: unknown, id = VIDEO_ID) {
  return new Request(`http://localhost/api/admin/videos/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest
}

function makeParams(id = VIDEO_ID) {
  return { params: Promise.resolve({ id }) }
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

function stubBackend(options: { superAdmin?: boolean; status?: number; body?: unknown } = {}) {
  const { superAdmin = true, status = 200, body = { success: true, data: { id: VIDEO_ID } } } = options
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

describe('PATCH /api/admin/videos/[id]', () => {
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

  it('proxies a valid patch and passes the response through', async () => {
    const { calls } = stubBackend({
      body: { success: true, data: { id: VIDEO_ID, title: 'Renamed' } },
    })

    const res = await PATCH(makeRequest({ title: 'Renamed' }), makeParams())
    const json = (await res.json()) as { data: { title: string } }

    expect(res.status).toBe(200)
    expect(json.data.title).toBe('Renamed')
    expect(calls[0].method).toBe('PATCH')
    expect(calls[0].url).toBe(`${BACKEND}/admin/videos/${VIDEO_ID}`)
    expect(calls[0].body).toEqual({ title: 'Renamed' })
  })

  it.each([
    ['title only', { title: 'T' }],
    ['url only', { url: 'https://u.example' }],
    ['thumbnail only', { thumbnail: 'https://t.example' }],
  ])('accepts a %s patch', async (_name, body) => {
    const { calls } = stubBackend()

    const res = await PATCH(makeRequest(body), makeParams())

    expect(res.status).toBe(200)
    expect(calls[0].body).toEqual(body)
  })

  it('returns 400 for an invalid video id', async () => {
    stubBackend()

    const res = await PATCH(makeRequest({ title: 'T' }, 'not-a-uuid'), makeParams('not-a-uuid'))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid video ID' })
  })

  it('returns 400 for an empty patch', async () => {
    stubBackend()

    const res = await PATCH(makeRequest({}), makeParams())

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 for a non-http(s) url or thumbnail', async () => {
    stubBackend()

    const url = await PATCH(makeRequest({ url: 'javascript:alert(1)' }), makeParams())
    expect(url.status).toBe(400)
    expect(await url.json()).toEqual({ error: 'Invalid input' })

    const thumb = await PATCH(makeRequest({ thumbnail: 'data:text/html,x' }), makeParams())
    expect(thumb.status).toBe(400)
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const res = await PATCH(makeRequest('nope{'), makeParams())
    expect(res.status).toBe(400)
  })

  it('passes a backend 404 through', async () => {
    stubBackend({ status: 404, body: { success: false, error: 'Video not found' } })

    const res = await PATCH(makeRequest({ title: 'T' }), makeParams())
    expect(res.status).toBe(404)
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await PATCH(makeRequest({ title: 'T' }), makeParams())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await PATCH(makeRequest({ title: 'T' }), makeParams())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})