import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { GET } from '@/app/api/admin/courses/[id]/drip-templates/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(id = COURSE_ID) {
  return new Request(`http://localhost/api/admin/courses/${id}/drip-templates`, {
    method: 'GET',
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
  const { superAdmin = true, status = 200, body = { success: true, data: [] } } = options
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
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('GET /api/admin/courses/[id]/drip-templates', () => {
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

  it('proxies the list to the backend and passes the response through', async () => {
    const templates = [
      { dayIndex: 0, resendTemplateId: 'tmpl_day1' },
      { dayIndex: 2, resendTemplateId: 'tmpl_day3' },
    ]
    const { calls } = stubBackend({ body: { success: true, data: templates } })

    const res = await GET(makeRequest(), makeParams())
    const json = (await res.json()) as { data: typeof templates }

    expect(res.status).toBe(200)
    expect(json.data).toEqual(templates)
    expect(calls[0]).toEqual({
      method: 'GET',
      url: `${BACKEND}/admin/courses/${COURSE_ID}/drip-templates`,
    })
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await GET(makeRequest('not-a-uuid'), makeParams('not-a-uuid'))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('passes through a backend 404 with its status', async () => {
    stubBackend({ status: 404, body: { success: false, error: 'Course not found' } })

    const res = await GET(makeRequest(), makeParams())

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ success: false, error: 'Course not found' })
  })

  it('passes through a 403 for a non-admin session', async () => {
    stubBackend({ superAdmin: false, status: 403, body: { error: 'Forbidden' } })

    const res = await GET(makeRequest(), makeParams())

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})