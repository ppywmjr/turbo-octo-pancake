import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { PUT } from '@/app/api/admin/courses/[id]/video-order/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const V1 = '7eb85f64-5717-4562-b3fc-2c963f66afbb'
const V2 = '8eb85f64-5717-4562-b3fc-2c963f66afcc'

function makeRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/courses/${COURSE_ID}/video-order`, {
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

function stubBackend(options: { superAdmin?: boolean; status?: number } = {}) {
  const { superAdmin = true, status = 200 } = options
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
    return new Response(JSON.stringify({ success: true }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('PUT /api/admin/courses/[id]/video-order', () => {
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

  it('proxies the reorder and passes the response through', async () => {
    const { calls } = stubBackend()

    const res = await PUT(makeRequest({ videoIds: [V2, V1] }), makeParams())

    expect(res.status).toBe(200)
    expect(calls[0].method).toBe('PUT')
    expect(calls[0].url).toBe(`${BACKEND}/admin/courses/${COURSE_ID}/video-order`)
    expect(calls[0].body).toEqual({ videoIds: [V2, V1] })
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await PUT(makeRequest({ videoIds: [V1] }), makeParams('not-a-uuid'))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('returns 400 for an empty videoIds array', async () => {
    stubBackend()

    const res = await PUT(makeRequest({ videoIds: [] }), makeParams())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 for non-uuid entries', async () => {
    stubBackend()

    const res = await PUT(makeRequest({ videoIds: [V1, 'nope'] }), makeParams())
    expect(res.status).toBe(400)
  })

  it('returns 400 for a missing videoIds field', async () => {
    stubBackend()

    const res = await PUT(makeRequest({}), makeParams())
    expect(res.status).toBe(400)
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const res = await PUT(makeRequest('nope{'), makeParams())
    expect(res.status).toBe(400)
  })

  it('returns 401 when there is no token', async () => {
    signIn(null)
    stubBackend()

    const res = await PUT(makeRequest({ videoIds: [V1] }), makeParams())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 for a non-admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await PUT(makeRequest({ videoIds: [V1] }), makeParams())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  it('passes a backend 400 (invalid permutation) through', async () => {
    stubBackend({ status: 400 })

    const res = await PUT(makeRequest({ videoIds: [V1] }), makeParams())
    expect(res.status).toBe(400)
  })
})