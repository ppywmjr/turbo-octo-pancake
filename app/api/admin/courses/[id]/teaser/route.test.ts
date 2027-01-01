import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { PUT } from '@/app/api/admin/courses/[id]/teaser/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const VIDEO_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/courses/${COURSE_ID}/teaser`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as NextRequest
}

function makeParams(id = COURSE_ID) {
  return { params: Promise.resolve({ id }) }
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

function stubBackend(options: { superAdmin?: boolean; status?: number; body?: unknown } = {}) {
  const { superAdmin = true, status = 200, body = { success: true, data: {} } } = options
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

describe('PUT /api/admin/courses/[id]/teaser', () => {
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

  it('sets the teaser and passes the response through', async () => {
    const { calls } = stubBackend({ body: { success: true, data: { teaserVideoId: VIDEO_ID } } })

    const res = await PUT(makeRequest({ videoId: VIDEO_ID }), makeParams())
    const json = (await res.json()) as { data: { teaserVideoId: string } }

    expect(res.status).toBe(200)
    expect(json.data.teaserVideoId).toBe(VIDEO_ID)
    expect(calls[0].method).toBe('PUT')
    expect(calls[0].url).toBe(`${BACKEND}/admin/courses/${COURSE_ID}/teaser`)
    expect(calls[0].body).toEqual({ videoId: VIDEO_ID })
  })

  it('clears the teaser with videoId null', async () => {
    const { calls } = stubBackend({ body: { success: true, data: { teaserVideoId: null } } })

    const res = await PUT(makeRequest({ videoId: null }), makeParams())

    expect(res.status).toBe(200)
    expect(calls[0].body).toEqual({ videoId: null })
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await PUT(makeRequest({ videoId: VIDEO_ID }), makeParams('not-a-uuid'))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('returns 400 for a non-uuid, non-null videoId', async () => {
    stubBackend()

    const res = await PUT(makeRequest({ videoId: 'nope' }), makeParams())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 for a missing videoId field', async () => {
    stubBackend()

    const res = await PUT(makeRequest({}), makeParams())
    expect(res.status).toBe(400)
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const res = await PUT(makeRequest('nope{'), makeParams())
    expect(res.status).toBe(400)
  })

  it('passes a backend 409 (teaser conflict) through', async () => {
    stubBackend({ status: 409, body: { success: false, error: 'Video is already the teaser of another course' } })

    const res = await PUT(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(409)
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await PUT(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await PUT(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})