import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { PUT, DELETE } from '@/app/api/admin/courses/[id]/drip-templates/[dayIndex]/route'

const BACKEND = 'http://localhost:3011'
const COURSE_ID = '7eb85f64-5717-4562-b3fc-2c963f66afbb'

function makeRequest(
  method: 'PUT' | 'DELETE',
  body?: unknown,
  id = COURSE_ID,
  dayIndex = '0',
) {
  return new Request(
    `http://localhost/api/admin/courses/${id}/drip-templates/${dayIndex}`,
    {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  ) as unknown as NextRequest
}

function makeParams(id = COURSE_ID, dayIndex = '0') {
  return { params: Promise.resolve({ id, dayIndex }) }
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

describe('/api/admin/courses/[id]/drip-templates/[dayIndex]', () => {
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

  it('PUT proxies the trimmed template id to the backend', async () => {
    const { calls } = stubBackend({
      body: { success: true, data: { dayIndex: 1, resendTemplateId: 'tmpl_day2' } },
    })

    // Padded input: the schema trims before proxying.
    const res = await PUT(
      makeRequest('PUT', { resendTemplateId: '  tmpl_day2  ' }, COURSE_ID, '1'),
      makeParams(COURSE_ID, '1'),
    )
    const json = (await res.json()) as { data: { dayIndex: number } }

    expect(res.status).toBe(200)
    expect(json.data.dayIndex).toBe(1)
    expect(calls[0]).toEqual({
      method: 'PUT',
      url: `${BACKEND}/admin/courses/${COURSE_ID}/drip-templates/1`,
      body: { resendTemplateId: 'tmpl_day2' },
    })
  })

  it('PUT passes through a backend 404 with its status', async () => {
    stubBackend({
      status: 404,
      body: { success: false, error: 'Course not found' },
    })

    const res = await PUT(
      makeRequest('PUT', { resendTemplateId: 'tmpl_x' }),
      makeParams(),
    )

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ success: false, error: 'Course not found' })
  })

  it('PUT returns 400 without a template id', async () => {
    stubBackend()

    const res = await PUT(makeRequest('PUT', {}), makeParams())

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it.each(['not-a-number', '-1', '1.5'])(
    'PUT returns 400 for an invalid day index (%s)',
    async (dayIndex) => {
      stubBackend()

      const res = await PUT(
        makeRequest('PUT', { resendTemplateId: 'tmpl_x' }, COURSE_ID, dayIndex),
        makeParams(COURSE_ID, dayIndex),
      )

      expect(res.status).toBe(400)
    },
  )

  it('DELETE proxies the clear and passes the 204 through', async () => {
    const { calls } = stubBackend({ status: 204 })

    const res = await DELETE(makeRequest('DELETE'), makeParams())

    expect(res.status).toBe(204)
    expect(calls[0]).toEqual({
      method: 'DELETE',
      url: `${BACKEND}/admin/courses/${COURSE_ID}/drip-templates/0`,
      body: undefined,
    })
  })

  it('DELETE passes through a backend 404', async () => {
    stubBackend({ status: 404, body: { success: false, error: 'No template configured for that day' } })

    const res = await DELETE(makeRequest('DELETE'), makeParams())

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({
      success: false,
      error: 'No template configured for that day',
    })
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await PUT(
      makeRequest('PUT', { resendTemplateId: 'tmpl_x' }, 'not-a-uuid'),
      makeParams('not-a-uuid'),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID or day' })
  })

  it('DELETE returns 400 for an invalid course id', async () => {
    stubBackend()

    const res = await DELETE(
      makeRequest('DELETE', undefined, 'not-a-uuid'),
      makeParams('not-a-uuid'),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID or day' })
  })

  it('PUT passes through the gate error when there is no session', async () => {
    signIn(null)
    stubBackend()

    const res = await PUT(
      makeRequest('PUT', { resendTemplateId: 'tmpl_x' }),
      makeParams(),
    )

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('DELETE passes through the gate error for a non-admin', async () => {
    stubBackend({ superAdmin: false, status: 403, body: { error: 'Forbidden' } })

    const res = await DELETE(makeRequest('DELETE'), makeParams())

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })
})