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
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns 403 — and proxies nothing — for a non-admin', async () => {
    const { fetchMock } = stubBackend({ superAdmin: false })

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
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
    expect(((await unknown.json()) as { error: string }).error).toContain(
      'is neither a video id nor a known tempId',
    )

    const dup = await POST(makeRequest({ videoIds: [V1, V1] }), makeParams())
    expect(dup.status).toBe(400)
    expect(((await dup.json()) as { error: string }).error).toContain('Duplicate entry')
  })

  it('rejects ids with leading or trailing junk (the uuid anchors are exact)', async () => {
    stubBackend({ currentVideos: [] })

    const trailing = await POST(makeRequest({ videoIds: [`${V1}x`] }), makeParams())
    expect(trailing.status).toBe(400)

    const leading = await POST(makeRequest({ videoIds: [`x${V1}`] }), makeParams())
    expect(leading.status).toBe(400)
  })

  it('accepts uppercase uuids (the id check is case-insensitive)', async () => {
    stubBackend({ currentVideos: [] })

    const upper = V1.toUpperCase()
    const res = await POST(makeRequest({ videoIds: [upper] }), makeParams())

    expect(res.status).toBe(200)
  })

  it('rejects a teaser that is not part of the final list', async () => {
    stubBackend()
    const res = await POST(makeRequest({ videoIds: [V1], teaserVideoId: V2 }), makeParams())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      error: 'Teaser video must be part of the final video list',
    })
  })

  it('applies the diff: detaches removed, attaches added, reorders, sets teaser', async () => {
    const { calls } = stubBackend({ currentVideos: [V1, V2] })

    // Draft: drop V2, keep V1, add V3 at the end, teaser V3.
    const res = await POST(
      makeRequest({ videoIds: [V1, V3], teaserVideoId: V3 }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as { success: boolean; data: { videoIds: string[] } }
    expect(json.success).toBe(true)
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

  it('maps a teaser temp id to the newly created video id', async () => {
    const { calls } = stubBackend({ currentVideos: [] })

    // The teaser is a not-yet-created video: its temp id must be resolved
    // to the real id before the teaser PUT.
    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID, V1],
        newVideos: [{ tempId: TEMP_ID, title: 'Fresh', url: 'https://example.com/fresh' }],
        teaserVideoId: TEMP_ID,
      }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      data: { videoIds: string[]; newVideoIdMap: Record<string, string>; teaserVideoId: string | null }
    }
    expect(json.data.teaserVideoId).toBe(V3)

    const teaser = calls.find((c) => c.path.endsWith('/teaser'))
    expect(teaser?.body).toEqual({ videoId: V3 })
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
    const json = (await res.json()) as {
      error: string
      failedStep: string
      appliedSteps: string[]
    }
    expect(json.failedStep).toBe('reorder')
    // The exact sequence of steps that landed is reported — nothing else.
    expect(json.appliedSteps).toEqual(['attach_videos'])
    expect(json.error).toContain('Failed while applying the draft (step: reorder)')
  })

  it('returns 400 for an invalid course id', async () => {
    stubBackend()

    const req = new Request('http://localhost/api/admin/courses/not-a-uuid/apply-draft', {
      method: 'POST',
      body: JSON.stringify({ videoIds: [V1] }),
    }) as NextRequest
    const res = await POST(req, { params: Promise.resolve({ id: 'not-a-uuid' }) })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid course ID' })
  })

  it('returns 400 for a malformed JSON body', async () => {
    stubBackend()

    const req = new Request(`http://localhost/api/admin/courses/${COURSE_ID}/apply-draft`, {
      method: 'POST',
      body: 'not-json{',
    }) as NextRequest
    const res = await POST(req, makeParams())

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
  })

  it('rejects duplicate tempIds in newVideos', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [
          { tempId: TEMP_ID, title: 'A', url: 'https://a.example' },
          { tempId: TEMP_ID, title: 'B', url: 'https://b.example' },
        ],
      }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Duplicate tempId in newVideos' })
  })

  it('rejects a newVideo with a non-http(s) url', async () => {
    const { fetchMock } = stubBackend()

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'javascript:alert(1)' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid input' })
    // The invalid draft never reaches the backend.
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a newVideo not referenced by videoIds', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({
        videoIds: [V1],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'https://a.example' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    const json = (await res.json()) as { error: string }
    expect(json.error).toContain('not referenced')
  })

  it('returns 503 when the backend URL is not configured', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL
    stubBackend()

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())
    expect(res.status).toBe(503)
  })

  it('reports load_current when the current membership cannot be read', async () => {
    stubBackend({
      responses: {
        [`GET /courses/${COURSE_ID}/videos`]: { status: 500 },
      },
    })

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string; appliedSteps: string[] }
    expect(json.failedStep).toBe('load_current')
    // Nothing landed before the failure.
    expect(json.appliedSteps).toEqual([])
  })

  it('tolerates a 404 on detach (already gone) and reports the step', async () => {
    stubBackend({
      currentVideos: [V1, V2],
      responses: {
        [`DELETE /courses/${COURSE_ID}/videos/${V2}`]: { status: 404 },
      },
    })

    // Draft drops V2; the backend says it is already gone — not an error.
    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(200)
    const json = (await res.json()) as { data: { videoIds: string[] } }
    expect(json.data.videoIds).toEqual([V1])
  })

  it('fails create_videos when the backend returns no video id', async () => {
    stubBackend({
      currentVideos: [],
      responses: {
        [`POST /courses/${COURSE_ID}/videos`]: { status: 201, body: { success: true, data: {} } },
      },
    })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'https://a.example' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(502)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('create_videos')
  })

  it('fails create_videos when the backend returns null data', async () => {
    stubBackend({
      currentVideos: [],
      responses: {
        [`POST /courses/${COURSE_ID}/videos`]: { status: 201, body: { success: true, data: null } },
      },
    })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'https://a.example' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(502)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('create_videos')
  })

  it('treats a missing data array as empty membership', async () => {
    const { calls } = stubBackend({
      responses: {
        [`GET /courses/${COURSE_ID}/videos`]: { status: 200, body: { success: true } },
      },
    })

    // No current videos: V1 must be attached, nothing detached.
    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(200)
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    const reorder = calls.find((c) => c.path.endsWith('/video-order'))
    expect(reorder?.body).toEqual({ videoIds: [V1] })
  })

  it('lists create_videos among applied steps when a later step fails', async () => {
    stubBackend({
      currentVideos: [],
      responses: {
        [`PUT /courses/${COURSE_ID}/video-order`]: { status: 500 },
      },
    })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'https://a.example' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string; appliedSteps: string[] }
    expect(json.failedStep).toBe('reorder')
    expect(json.appliedSteps).toEqual(['create_videos'])
  })

  it('lists detach, attach and reorder steps when the teaser fails', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PUT /courses/${COURSE_ID}/teaser`]: { status: 500 },
      },
    })

    // Draft: drop V1, add V2 — detach + attach land, reorder lands, teaser fails.
    const res = await POST(makeRequest({ videoIds: [V2], teaserVideoId: V2 }), makeParams())

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string; appliedSteps: string[] }
    expect(json.failedStep).toBe('teaser')
    expect(json.appliedSteps).toEqual(['detach_videos', 'attach_videos', 'reorder'])
  })

  it('creates a video with a short thumbnail', async () => {
    stubBackend({ currentVideos: [] })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [
          { tempId: TEMP_ID, title: 'A', url: 'https://a.example', thumbnail: 'https://t.example' },
        ],
      }),
      makeParams(),
    )

    expect(res.status).toBe(200)
  })

  it('reports create_videos when a new-video creation fails', async () => {
    stubBackend({
      currentVideos: [],
      responses: {
        [`POST /courses/${COURSE_ID}/videos`]: { status: 500 },
      },
    })

    const res = await POST(
      makeRequest({
        videoIds: [TEMP_ID],
        newVideos: [{ tempId: TEMP_ID, title: 'A', url: 'https://a.example' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('create_videos')
  })

  it('reports detach_videos when a detach fails (non-404)', async () => {
    stubBackend({
      currentVideos: [V1, V2],
      responses: {
        [`DELETE /courses/${COURSE_ID}/videos/${V2}`]: { status: 500 },
      },
    })

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('detach_videos')
  })

  it('reports attach_videos when an attach fails (non-409)', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`POST /courses/${COURSE_ID}/videos`]: { status: 500 },
      },
    })

    const res = await POST(makeRequest({ videoIds: [V1, V2] }), makeParams())

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('attach_videos')
  })

  it('reports teaser when the teaser update fails', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PUT /courses/${COURSE_ID}/teaser`]: { status: 500 },
      },
    })

    const res = await POST(makeRequest({ videoIds: [V1], teaserVideoId: V1 }), makeParams())

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('teaser')
  })
})

describe('POST /api/admin/courses/[id]/apply-draft — updatedVideos', () => {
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

  it('PATCHes edited existing videos before reordering', async () => {
    const { calls } = stubBackend({ currentVideos: [V1, V2] })

    const res = await POST(
      makeRequest({
        videoIds: [V1, V2],
        updatedVideos: [{ videoId: V1, title: 'Renamed', url: 'https://example.com/new' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const patchCall = calls.find((c) => c.method === 'PATCH')
    expect(patchCall).toBeDefined()
    expect(patchCall!.path).toBe(`/videos/${V1}`)
    expect(patchCall!.body).toEqual({
      title: 'Renamed',
      url: 'https://example.com/new',
      thumbnail: undefined,
    })
    // The update runs before the reorder step.
    const patchIndex = calls.findIndex((c) => c.method === 'PATCH')
    const reorderIndex = calls.findIndex((c) => c.path.endsWith('/video-order'))
    expect(patchIndex).toBeLessThan(reorderIndex)
  })

  it.each([
    ['title only', { title: 'T' }],
    ['url only', { url: 'https://u.example' }],
    ['thumbnail only', { thumbnail: 'https://t.example' }],
  ])('accepts an updatedVideos entry with %s', async (_name, fields) => {
    const { calls } = stubBackend({ currentVideos: [V1] })

    const res = await POST(
      makeRequest({ videoIds: [V1], updatedVideos: [{ videoId: V1, ...fields }] }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const patchCall = calls.find((c) => c.method === 'PATCH')
    expect(patchCall?.path).toBe(`/videos/${V1}`)
    expect(patchCall?.body).toEqual(fields)
  })

  it('tolerates a 404 on an edited video (concurrently deleted)', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PATCH /videos/${V1}`]: { status: 404, body: { success: false, error: 'Video not found' } },
      },
    })

    const res = await POST(
      makeRequest({ videoIds: [V1], updatedVideos: [{ videoId: V1, title: 'Gone' }] }),
      makeParams(),
    )

    expect(res.status).toBe(200)
  })

  it('reports update_videos when a field update fails (non-404)', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PATCH /videos/${V1}`]: { status: 500 },
      },
    })

    const res = await POST(
      makeRequest({ videoIds: [V1], updatedVideos: [{ videoId: V1, title: 'Broken' }] }),
      makeParams(),
    )

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string }
    expect(json.failedStep).toBe('update_videos')
  })

  it('lists update_videos and reorder in appliedSteps when the teaser fails', async () => {
    stubBackend({
      currentVideos: [V1],
      responses: {
        [`PUT /courses/${COURSE_ID}/teaser`]: { status: 500 },
      },
    })

    // The edit lands, the reorder lands, then the teaser step fails.
    const res = await POST(
      makeRequest({
        videoIds: [V1],
        teaserVideoId: V1,
        updatedVideos: [{ videoId: V1, title: 'Renamed' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(500)
    const json = (await res.json()) as { failedStep: string; appliedSteps: string[] }
    expect(json.failedStep).toBe('teaser')
    expect(json.appliedSteps).toEqual(['update_videos', 'reorder'])
  })

  it('rejects an updatedVideos entry with no editable field', async () => {
    stubBackend()

    const res = await POST(
      makeRequest({ videoIds: [V1], updatedVideos: [{ videoId: V1 }] }),
      makeParams(),
    )

    expect(res.status).toBe(400)
  })

  it('rejects duplicate videoIds in updatedVideos', async () => {
    stubBackend({ currentVideos: [V1] })

    const res = await POST(
      makeRequest({
        videoIds: [V1],
        updatedVideos: [
          { videoId: V1, title: 'A' },
          { videoId: V1, title: 'B' },
        ],
      }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Duplicate videoId in updatedVideos' })
  })

  it('rejects an updatedVideos entry for a video not on the course', async () => {
    const { calls } = stubBackend({ currentVideos: [V1] })

    const res = await POST(
      makeRequest({ videoIds: [V1], updatedVideos: [{ videoId: V2, title: 'Stray' }] }),
      makeParams(),
    )

    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('not on this course')
    // Nothing was proxied beyond the membership load.
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })

  it('accepts an edit on a video that is being attached in the same draft', async () => {
    const { calls } = stubBackend({ currentVideos: [V1] })

    const res = await POST(
      makeRequest({
        videoIds: [V1, V2],
        updatedVideos: [{ videoId: V2, title: 'Attached and renamed' }],
      }),
      makeParams(),
    )

    expect(res.status).toBe(200)
    const patchCall = calls.find((c) => c.method === 'PATCH')
    expect(patchCall?.path).toBe(`/videos/${V2}`)
  })

  it('works with no updatedVideos at all (unchanged behaviour)', async () => {
    const { calls } = stubBackend({ currentVideos: [V1] })

    const res = await POST(makeRequest({ videoIds: [V1] }), makeParams())

    expect(res.status).toBe(200)
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })
})