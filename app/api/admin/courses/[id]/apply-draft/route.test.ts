import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { POST } from '@/app/api/admin/courses/[id]/apply-draft/route'

const COURSE_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const V1 = '7eb85f64-5717-4562-b3fc-2c963f66afbb'
const V2 = '8eb85f64-5717-4562-b3fc-2c963f66afcc'
const V3 = '9eb85f64-5717-4562-b3fc-2c963f66addD'.toLowerCase()
const TEMP_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

interface BackendCall {
  method: string
  path: string
  body?: unknown
}

function makeRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/courses/${COURSE_ID}/apply-draft`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as NextRequest
}

function makeParams() {
  return { params: Promise.resolve({ id: COURSE_ID }) }
}

/**
 * Routes the fetch stub: /me answers the admin check, /admin/* records the
 * call and returns whatever `responses` says for it (default: success).
 */
function stubBackend(options: {
  superAdmin?: boolean
  currentVideos?: string[]
  responses?: Record<string, { status: number; body?: unknown }>
} = {}) {
  const { superAdmin = true, currentVideos = [V1, V2], responses = {} } = options
  const calls: BackendCall[] = []

  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const urlString = String(url)
    const parsed = new URL(urlString)

    if (parsed.pathname === '/me') {
      return new Response(JSON.stringify({ success: true, data: { superAdmin } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const method = (init?.method ?? 'GET').toUpperCase()
    const path = parsed.pathname.replace(/^\/admin/, '')
    calls.push({
      method,
      path,
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    })

    // Default answers per operation.
    let status = 200
    let body: unknown = { success: true, data: {} }
    if (method === 'GET' && path.endsWith('/videos')) {
      body = { success: true, data: currentVideos.map((id) => ({ id, position: 1 })) }
    } else if (method === 'POST' && init && JSON.parse(init.body as string).video) {
      status = 201
      body = { success: true, data: { id: V3, position: 3 } }
    } else if (method === 'DELETE') {
      status = 204
      body = undefined
    }

    const override = responses[`${method} ${path}`]
    if (override) {
      status = override.status
      body = override.body
    }

    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, calls }
}

describe('POST /api/admin/courses/[id]/apply-draft', () => {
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

  it('returns 401 when there is no auth token', async () => {
    vi.mocked(auth).mockResolvedValue({
      getToken: vi.fn().mockResolvedValue(null),
    } as never)
    stubBackend()

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())
    expect(res.status).toBe(401)
  })

  it('returns 403 — and proxies nothing — for a non-admin', async () => {
    const { fetchMock } = stubBackend({ superAdmin: false })

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(403)
    // Only the /me check hit the network.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects an empty videoIds list', async () => {
    stubBackend()
    const res = await POST(makeRequest({ videoIds: [] }), makeParams())
    expect(res.status).toBe(400)
  })

  it('rejects unknown or duplicated videoIds entries', async () => {
    stubBackend()

    const unknown = await POST(makeRequest({ videoIds: [V1, 'not-an-id'] }), makeParams())
    expect(unknown.status).toBe(400)

    const dup = await POST(makeRequest({ videoIds: [V1, V1] }), makeParams())
    expect(dup.status).toBe(400)
  })

  it('rejects a teaser that is not part of the final list', async () => {
    stubBackend()
    const res = await POST(makeRequest({ videoIds: [V1], teaserVideoId: V2 }), makeParams())
    expect(res.status).toBe(400)
  })

  it('applies the diff: detaches removed, attaches added, reorders, sets teaser', async () => {
    const { calls } = stubBackend({ currentVideos: [V1, V2] })

    // Draft: drop V2, keep V1, add V3 at the end, teaser V3.
    const res = await POST(
      makeRequest({ videoIds: [V1, V3], teaserVideoId: V3 }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as { data: { videoIds: string[] } }
    expect(json.data.videoIds).toEqual([V1, V3])

    const methods = calls.map((c) => `${c.method} ${c.path}`)
    expect(methods).toEqual([
      `GET /courses/${COURSE_ID}/videos`,
      `DELETE /courses/${COURSE_ID}/videos/${V2}`,
      `POST /courses/${COURSE_ID}/videos`,
      `PUT /courses/${COURSE_ID}/video-order`,
      `PUT /courses/${COURSE_ID}/teaser`,
    ])
    const attach = calls.find((c) => c.method === 'POST')
    expect(attach?.body).toEqual({ videoId: V3 })
    const order = calls.find((c) => c.path.endsWith('/video-order'))
    expect(order?.body).toEqual({ videoIds: [V1, V3] })
    const teaser = calls.find((c) => c.path.endsWith('/teaser'))
    expect(teaser?.body).toEqual({ videoId: V3 })
  })

  it('creates newVideos, maps temp ids, and orders them inline', async () => {
    const { calls } = stubBackend({ currentVideos: [V1] })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID, V1],
        newVideos: [{ tempId: TEMP_ID, title: 'Fresh', url: 'https://example.com/fresh' }],
        teaserVideoId: null,
      }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      data: { videoIds: string[]; newVideoIdMap: Record<string, string> }
    }
    expect(json.data.newVideoIdMap[TEMP_ID]).toBe(V3)
    // The temp id is replaced by the real id in the final order.
    expect(json.data.videoIds).toEqual([V3, V1])

    const create = calls.find((c) => c.method === 'POST' && (c.body as { video?: unknown })?.video)
    expect(create?.body).toMatchObject({ video: { title: 'Fresh' } })
  })

  it('tolerates already-done responses so a retry converges', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        // The video is already gone / already attached.
        [`DELETE /courses/${COURSE_ID}/videos/${V2}`]: { status: 404 },
        [`POST /courses/${COURSE_ID}/videos`]: { status: 409 },
      },
    })

    const res = await POST(
      makeRequest({ videoIds: [V1, V2], teaserVideoId: null }),
      makeParams(),
    )
    // V2 attach 409 tolerated; nothing else to do but reorder + teaser.
    expect(res.status).toBe(200)
  })

  it('reports the failed step when a later call fails, keeping the draft retryable', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PUT /courses/${COURSE_ID}/video-order`]: { status: 500 },
      },
    })

    const res = await POST(
      makeRequest({ videoIds: [V1, V2], teaserVideoId: null }),
      makeParams(),
    )

    // The backend's status is passed through for mid-sequence failures.
    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string; appliedSteps: string[] }
    expect(json.failedStep).toBe('reorder')
    // The detach/attach steps that did land are reported.
    expect(json.appliedSteps).toContain('attach_videos')
  })
})