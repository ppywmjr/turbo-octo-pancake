import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { POST } from '@/app/api/admin/courses/[id]/videos/route'

const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const VIDEO_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/courses/${COURSE_ID}/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as NextRequest
}

function makeParams() {
  return { params: Promise.resolve({ id: COURSE_ID }) }
}

/**
 * Routes the fetch stub: GET /me answers the super-admin check, everything
 * else is the proxied mutation.
 */
function stubBackend(options: { superAdmin?: boolean; mutationStatus?: number; mutationBody?: unknown } = {}) {
  const { superAdmin = true, mutationStatus = 201, mutationBody = { success: true, data: { id: VIDEO_ID, position: 3 } } } = options
  const fetchMock = vi.fn(async (url: string | URL | Request) => {
    const urlString = String(url)
    if (urlString.endsWith('/me')) {
      return new Response(JSON.stringify({ success: true, data: { superAdmin } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(JSON.stringify(mutationBody), {
      status: mutationStatus,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('POST /api/admin/courses/[id]/videos', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
    vi.mocked(auth).mockResolvedValue({
      getToken: vi.fn().mockResolvedValue('test-jwt'),
    } as never)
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

  it('returns 400 for an invalid course id', async () => {
    const req = new Request('http://localhost/api/admin/courses/not-a-uuid/videos', {
      method: 'POST',
      body: JSON.stringify({ videoId: VIDEO_ID }),
    }) as NextRequest
    const res = await POST(req, { params: Promise.resolve({ id: 'not-a-uuid' }) })
    expect(res.status).toBe(400)
  })

  it('returns 400 when neither videoId nor video is given', async () => {
    const res = await POST(makeRequest({}), makeParams())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 when both videoId and video are given', async () => {
    const res = await POST(
      makeRequest({ videoId: VIDEO_ID, video: { title: 'X', url: 'https://x.example' } }),
      makeParams(),
    )
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const req = new Request('http://localhost/api/admin/courses/not-a-uuid/videos', {
      method: 'POST',
      body: JSON.stringify({ videoId: VIDEO_ID }),
    }) as NextRequest
    const res = await POST(req, { params: Promise.resolve({ id: 'not-a-uuid' }) })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const req = new Request(`http://localhost/api/admin/courses/${COURSE_ID}/videos`, {
      method: 'POST',
      body: 'not-json{',
    }) as NextRequest
    const res = await POST(req, makeParams())
    expect(res.status).toBe(400)
  })

  it('accepts title, url and thumbnail at their length boundaries', async () => {
    stubBackend({ mutationStatus: 201 })

    const res = await POST(
      makeRequest({
        video: {
          title: 't'.repeat(200),
          // Exactly 2000 chars, and valid http(s) URLs.
          url: 'https://u.example/' + 'u'.repeat(1982),
          thumbnail: 'https://t.example/' + 'x'.repeat(1982),
        },
      }),
      makeParams(),
    )
    expect(res.status).toBe(201)
  })

  it('returns 400 for a non-http(s) new-video url', async () => {
    const fetchMock = stubBackend()

    const res = await POST(
      makeRequest({ video: { title: 'New', url: 'javascript:alert(1)' } }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
    // Nothing was proxied to the backend.
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts a short thumbnail (guards max() against a min() mutant)', async () => {
    stubBackend({ mutationStatus: 201 })

    const res = await POST(
      makeRequest({ video: { title: 'New', url: 'https://x.example', thumbnail: 'https://t.example' } }),
      makeParams(),
    )
    expect(res.status).toBe(201)
  })

  it('returns 400 when the new-video title exceeds 200 characters', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({ video: { title: 't'.repeat(201), url: 'https://x.example' } }),
      makeParams(),
    )
    expect(res.status).toBe(400)
  })

  it('returns 400 when the new-video url exceeds 2000 characters', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({ video: { title: 'New', url: 'u'.repeat(2001) } }),
      makeParams(),
    )
    expect(res.status).toBe(400)
  })

  it('returns 400 for an invalid new-video body (empty title)', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({ video: { title: '', url: 'https://x.example' } }),
      makeParams(),
    )
    expect(res.status).toBe(400)
  })

  it('returns 401 when there is no auth token', async () => {
    vi.mocked(auth).mockResolvedValue({
      getToken: vi.fn().mockResolvedValue(null),
    } as never)

    const res = await POST(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(401)
  })

  it('returns 403 — and never proxies — for a non-admin', async () => {
    const fetchMock = stubBackend({ superAdmin: false })

    const res = await POST(makeRequest({ videoId: VIDEO_ID }), makeParams())

    expect(res.status).toBe(403)
    const body = await res.json() as { error: string }
    expect(body.error).toBe('Forbidden')
    // Only the /me check hit the network — the mutation was not proxied.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('/me')
  })

  it('proxies an attach request for an admin and passes the status through', async () => {
    const fetchMock = stubBackend({ mutationStatus: 201 })

    const res = await POST(makeRequest({ videoId: VIDEO_ID }), makeParams())

    expect(res.status).toBe(201)
    const mutationCall = fetchMock.mock.calls.find((call) =>
      String(call[0]).includes(`/admin/courses/${COURSE_ID}/videos`),
    ) as [string, RequestInit] | undefined
    expect(mutationCall).toBeDefined()
    const init = mutationCall![1]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ videoId: VIDEO_ID })
    // The caller's Clerk token is forwarded so the backend sees the real user.
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-jwt')
  })

  it('passes a backend 409 (duplicate) through', async () => {
    stubBackend({
      mutationStatus: 409,
      mutationBody: { success: false, error: 'Video is already on this course' },
    })

    const res = await POST(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(409)
  })

  it('returns 503 when the backend URL is not configured', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const res = await POST(makeRequest({ videoId: VIDEO_ID }), makeParams())
    expect(res.status).toBe(503)
  })
})