import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { PATCH } from '@/app/api/admin/courses/[id]/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(body: unknown, id = COURSE_ID) {
  return new Request(`http://localhost/api/admin/courses/${id}`, {
    method: 'PATCH',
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
  const { superAdmin = true, status = 200, body = { success: true, data: { id: COURSE_ID } } } = options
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

describe('PATCH /api/admin/courses/[id]', () => {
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

  it('proxies a valid patch to the /admin alias and passes the response through', async () => {
    const { calls } = stubBackend({
      body: { success: true, data: { id: COURSE_ID, title: 'Renamed' } },
    })

    const res = await PATCH(makeRequest({ title: 'Renamed' }), makeParams())
    const json = (await res.json()) as { data: { title: string } }

    expect(res.status).toBe(200)
    expect(json.data.title).toBe('Renamed')
    expect(calls[0].method).toBe('PATCH')
    expect(calls[0].url).toBe(`${BACKEND}/admin/courses/${COURSE_ID}`)
    expect(calls[0].body).toEqual({ title: 'Renamed' })
  })

  it.each([
    ['title only', { title: 'T' }],
    ['description only', { description: 'D' }],
    ['thumbnail only', { thumbnail: 'https://t.example' }],
    ['sortOrder only', { sortOrder: 3 }],
    ['isPublished only', { isPublished: true }],
    ['isFree only', { isFree: false }],
    ['isUnlisted only', { isUnlisted: true }],
  ])('accepts a %s patch', async (_name, body) => {
    const { calls } = stubBackend()

    const res = await PATCH(makeRequest(body), makeParams())

    expect(res.status).toBe(200)
    expect(calls[0].body).toEqual(body)
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await PATCH(makeRequest({ title: 'T' }, 'not-a-uuid'), makeParams('not-a-uuid'))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('returns 400 for an empty patch', async () => {
    stubBackend()

    const res = await PATCH(makeRequest({}), makeParams())

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('does not proxy teaserVideoId (not part of the details whitelist)', async () => {
    const { calls } = stubBackend()

    const res = await PATCH(
      makeRequest({ title: 'T', teaserVideoId: '9eb85f64-5717-4562-b3fc-2c963f66afbb' }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    expect(calls[0].body).toEqual({ title: 'T' })
  })

  it('returns 400 for a non-http(s) thumbnail', async () => {
    stubBackend()

    const res = await PATCH(makeRequest({ thumbnail: 'javascript:alert(1)' }), makeParams())

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const res = await PATCH(makeRequest('nope{'), makeParams())
    expect(res.status).toBe(400)
  })

  it('passes a backend 404 through', async () => {
    stubBackend({ status: 404, body: { success: false, error: 'Course not found' } })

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