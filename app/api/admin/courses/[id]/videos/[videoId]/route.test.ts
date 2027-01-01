import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { DELETE } from '@/app/api/admin/courses/[id]/videos/[videoId]/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const VIDEO_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest() {
  return new Request(
    `http://localhost/api/admin/courses/${COURSE_ID}/videos/${VIDEO_ID}`,
    { method: 'DELETE' },
  ) as unknown as NextRequest
}

function makeParams(courseId = COURSE_ID, videoId = VIDEO_ID) {
  return { params: Promise.resolve({ id: courseId, videoId }) }
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

function stubBackend(options: { superAdmin?: boolean; status?: number; body?: unknown } = {}) {
  const { superAdmin = true, status = 204, body } = options
  const calls: Array<{ method: string; url: string }> = []
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const urlString = String(url)
    if (urlString.endsWith('/me')) {
      return new Response(JSON.stringify({ success: true, data: { superAdmin } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    calls.push({ method: init?.method ?? 'GET', url: urlString })
    if (status === 204) {
      return new Response(null, { status: 204 })
    }
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('DELETE /api/admin/courses/[id]/videos/[videoId]', () => {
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

  it('proxies the detach and returns an empty 204', async () => {
    const { calls } = stubBackend()

    const res = await DELETE(makeRequest(), makeParams())

    expect(res.status).toBe(204)
    expect(calls[0].method).toBe('DELETE')
    expect(calls[0].url).toBe(`${BACKEND}/admin/courses/${COURSE_ID}/videos/${VIDEO_ID}`)
  })

  it('passes a backend JSON error through with its status', async () => {
    stubBackend({ status: 404, body: { success: false, error: 'Video is not on this course' } })

    const res = await DELETE(makeRequest(), makeParams())
    const json = (await res.json()) as { error: string }

    expect(res.status).toBe(404)
    expect(json.error).toBe('Video is not on this course')
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await DELETE(makeRequest(), makeParams('not-a-uuid'))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid ID' })
  })

  it('returns 400 for an invalid video id', async () => {
    stubBackend()

    const res = await DELETE(makeRequest(), makeParams(COURSE_ID, 'nope'))
    expect(res.status).toBe(400)
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await DELETE(makeRequest(), makeParams())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await DELETE(makeRequest(), makeParams())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})