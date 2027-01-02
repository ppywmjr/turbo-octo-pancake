import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { POST } from '@/app/api/admin/courses/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/admin/courses', {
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

function stubBackend(options: { superAdmin?: boolean; status?: number; body?: unknown } = {}) {
  const { superAdmin = true, status = 201, body = { success: true, data: { id: COURSE_ID } } } = options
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

describe('POST /api/admin/courses', () => {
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

  it('proxies a valid create to POST /admin/courses and passes the response through', async () => {
    const { calls } = stubBackend({
      body: { success: true, data: { id: COURSE_ID, title: 'New Course' } },
    })

    const res = await POST(makeRequest({ title: 'New Course', isPublished: true }))
    const json = (await res.json()) as { data: { id: string } }

    expect(res.status).toBe(201)
    expect(json.data.id).toBe(COURSE_ID)
    expect(calls[0].method).toBe('POST')
    expect(calls[0].url).toBe(`${BACKEND}/admin/courses`)
    expect(calls[0].body).toEqual({ title: 'New Course', isPublished: true })
  })

  it('passes isUnlisted through when published', async () => {
    const { calls } = stubBackend()

    const res = await POST(
      makeRequest({ title: 'New Course', isPublished: true, isUnlisted: true }),
    )

    expect(res.status).toBe(201)
    expect(calls[0].body).toEqual({ title: 'New Course', isPublished: true, isUnlisted: true })
  })

  it.each([
    ['a missing title', { description: 'no title' }],
    ['an empty title', { title: '' }],
    ['isUnlisted without isPublished', { title: 'T', isUnlisted: true }],
    ['a non-http thumbnail', { title: 'T', thumbnail: 'javascript:alert(1)' }],
    ['a negative sort order', { title: 'T', sortOrder: -1 }],
  ])('rejects %s with 400 without calling the backend', async (_name, body) => {
    const { calls } = stubBackend()

    const res = await POST(makeRequest(body))
    const json = (await res.json()) as { error: string }

    expect(res.status).toBe(400)
    expect(json.error).toBe('Invalid input')
    expect(calls).toHaveLength(0)
  })

  it('rejects a malformed body with 400', async () => {
    const { calls } = stubBackend()

    const res = await POST(makeRequest('not json'))
    const json = (await res.json()) as { error: string }

    expect(res.status).toBe(400)
    expect(json.error).toBe('Invalid input')
    expect(calls).toHaveLength(0)
  })

  it('returns 401 when there is no session', async () => {
    signIn(null)
    const { calls } = stubBackend()

    const res = await POST(makeRequest({ title: 'Sneaky' }))
    const json = (await res.json()) as { error: string }

    expect(res.status).toBe(401)
    expect(json.error).toBe('Unauthorized')
    expect(calls).toHaveLength(0)
  })

  it('returns 403 when the caller is not a super admin', async () => {
    stubBackend({ superAdmin: false })

    const res = await POST(makeRequest({ title: 'Sneaky' }))
    const json = (await res.json()) as { error: string }

    expect(res.status).toBe(403)
    expect(json.error).toBe('Forbidden')
  })
})