import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Video } from '@/app/types/video'

vi.mock('server-only', () => ({}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import { fetchCourseVideos, fetchCourseSyllabus, fetchCourseProgress, fetchPublicCourseVideo } from '@/app/lib/courseVideos'

const MOCK_VIDEOS: Video[] = [
  {
    id: 'vid-1',
    title: 'Flutter Basics',
    url: 'https://www.youtube.com/watch?v=vid-1',
    thumbnail: 'https://i.ytimg.com/vi/vid-1/hqdefault.jpg',
    watched: false,
    progressSecs: 0,
  },
  {
    id: 'vid-2',
    title: 'Flutter Advanced',
    url: 'https://www.youtube.com/watch?v=vid-2',
    thumbnail: 'https://i.ytimg.com/vi/vid-2/hqdefault.jpg',
    watched: true,
    progressSecs: 0,
  },
]

describe('fetchCourseVideos', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET
  const COURSE_ID = 'course-abc'

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue('test-jwt') } as never)
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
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

  it('returns empty array when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const result = await fetchCourseVideos(COURSE_ID)

    expect(fetch).not.toHaveBeenCalled()
    expect(result).toEqual([])
  })

  it('defaults progressSecs to 0 when items in the array omit progressSecs', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    const mockVideosWithoutProgress = [
      {
        id: 'vid-1',
        title: 'Flutter Basics',
        url: 'https://www.youtube.com/watch?v=vid-1',
        thumbnail: 'https://i.ytimg.com/vi/vid-1/hqdefault.jpg',
        watched: false,
      },
    ]
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: mockVideosWithoutProgress }), { status: 200 }),
    )

    const result = await fetchCourseVideos(COURSE_ID)

    expect(result).toEqual([{
      id: 'vid-1',
      title: 'Flutter Basics',
      url: 'https://www.youtube.com/watch?v=vid-1',
      thumbnail: 'https://i.ytimg.com/vi/vid-1/hqdefault.jpg',
      watched: false,
      progressSecs: 0,
      isLocked: false,
      releasedAt: null,
    }])
  })

  it('fetches from /me/courses/:id/videos with correct URL and Bearer token', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: MOCK_VIDEOS }), { status: 200 }),
    )

    const result = await fetchCourseVideos(COURSE_ID)

    expect(fetch).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe(`http://localhost:3011/me/courses/${COURSE_ID}/videos`)
    expect((calledInit.headers as Record<string, string>)['Authorization']).toBe('Bearer test-jwt')
    expect((calledInit.headers as Record<string, string>)['x-internal-api-key']).toBe('test-internal-secret')
    expect((calledInit.headers as Record<string, string>)['Accept']).toBe('application/json')
    expect(calledInit.cache).toBe('no-store')
    expect(result).toEqual(MOCK_VIDEOS.map((v) => ({ ...v, isLocked: false, releasedAt: null })))
  })

  it('maps drip lock flags and null urls through the authenticated mapping', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 'vid-1', title: 'Unreleased', url: null, thumbnail: 't', watched: false, progressSecs: 0, isLocked: true },
            { id: 'vid-2', title: 'Released', url: 'u2', thumbnail: 't', watched: false, progressSecs: 0, isLocked: false },
          ],
        }),
        { status: 200 },
      ),
    )

    const result = await fetchCourseVideos(COURSE_ID)

    expect(result).toEqual([
      { id: 'vid-1', title: 'Unreleased', url: '', thumbnail: 't', watched: false, progressSecs: 0, isLocked: true, releasedAt: null },
      { id: 'vid-2', title: 'Released', url: 'u2', thumbnail: 't', watched: false, progressSecs: 0, isLocked: false, releasedAt: null },
    ])
  })

  it('interpolates the courseId into the URL correctly', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [] }), { status: 200 }),
    )

    await fetchCourseVideos('different-course-id')

    const [calledUrl] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe('http://localhost:3011/me/courses/different-course-id/videos')
  })

  it('throws when auth token is null', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue(null) } as never)

    await expect(fetchCourseVideos(COURSE_ID)).rejects.toThrow('User is not authenticated')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('throws when the API returns a non-ok status', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 404 }))

    await expect(fetchCourseVideos(COURSE_ID)).rejects.toThrow('Course videos API responded with 404')
  })

  it('throws when fetch throws a network error', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockRejectedValueOnce(new Error('Network failure'))

    await expect(fetchCourseVideos(COURSE_ID)).rejects.toThrow('Network failure')
  })
})

describe('fetchCourseVideos (single video)', () => {
  const COURSE_ID = 'course-abc'
  const VIDEO_ID = 'vid-1'
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue('test-jwt') } as never)
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
    vi.spyOn(console, 'log').mockImplementation(() => { })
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

  it('returns null when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const result = await fetchCourseVideos(COURSE_ID, VIDEO_ID)

    expect(fetch).not.toHaveBeenCalled()
    expect(result).toBeNull()
  })

  it('fetches from /me/courses/:id/videos/:videoId with correct URL', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    const mockVideoData = {
      data: {
        id: VIDEO_ID,
        title: 'Flutter Basics',
        url: 'https://www.youtube.com/watch?v=abc',
        thumbnail: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
        watched: false,
        progressSecs: 120,
      },
    }
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(mockVideoData), { status: 200 }),
    )

    const result = await fetchCourseVideos(COURSE_ID, VIDEO_ID)

    const [calledUrl] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe(`http://localhost:3011/me/courses/${COURSE_ID}/videos/${VIDEO_ID}`)
    expect(result).toMatchObject({
      id: VIDEO_ID,
      title: 'Flutter Basics',
      watched: false,
      progressSecs: 120,
    })
  })

  it('defaults progressSecs to 0 when the API omits it', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    const mockVideoData = {
      data: {
        id: VIDEO_ID,
        title: 'Flutter Basics',
        url: 'https://www.youtube.com/watch?v=abc',
        thumbnail: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
        watched: true,
      },
    }
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(mockVideoData), { status: 200 }),
    )

    const result = await fetchCourseVideos(COURSE_ID, VIDEO_ID)

    expect(result).toMatchObject({ progressSecs: 0 })
  })

  it('throws when auth token is null', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue(null) } as never)

    await expect(fetchCourseVideos(COURSE_ID, VIDEO_ID)).rejects.toThrow('User is not authenticated')
  })

  it('throws when the API returns a non-ok status', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 403 }))

    await expect(fetchCourseVideos(COURSE_ID, VIDEO_ID)).rejects.toThrow('Course videos API responded with 403')
  })
})

describe('fetchCourseSyllabus', () => {
  const COURSE_ID = 'course-abc'
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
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

  it('returns empty array when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(fetch).not.toHaveBeenCalled()
    expect(result).toEqual([])
  })

  it('fetches from the public /courses/:id/videos endpoint without an auth token', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: MOCK_VIDEOS }), { status: 200 }),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(fetch).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe(`http://localhost:3011/courses/${COURSE_ID}/videos`)
    const headers = calledInit.headers as Record<string, string>
    expect(headers['Authorization']).toBeUndefined()
    expect(headers['x-internal-api-key']).toBe('test-internal-secret')
    expect(headers['Accept']).toBe('application/json')
    expect(calledInit.cache).toBe('no-store')
    expect(result).toEqual(MOCK_VIDEOS.map((v) => ({ ...v, isLocked: true, releasedAt: null })))
  })

  it('accepts a top-level array response', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(MOCK_VIDEOS), { status: 200 }),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(result).toEqual(MOCK_VIDEOS.map((v) => ({ ...v, isLocked: true, releasedAt: null })))
  })

  it('passes through the isLocked flag from the API', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 'vid-1', title: 'Teaser', url: 'u', thumbnail: 't', watched: false, progressSecs: 0, isLocked: false },
            { id: 'vid-2', title: 'Locked', url: 'u', thumbnail: 't', watched: false, progressSecs: 0, isLocked: true },
          ],
        }),
        { status: 200 },
      ),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(result.map((v) => v.isLocked)).toEqual([false, true])
  })

  it('returns empty array when the response has neither a data key nor is an array', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({}), { status: 200 }),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(result).toEqual([])
  })

  it('defaults progressSecs to 0 and treats a missing isLocked flag as locked', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: [{ id: 'vid-1', title: 'T', url: 'u', thumbnail: 't', watched: false }] }),
        { status: 200 },
      ),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(result).toEqual([
      { id: 'vid-1', title: 'T', url: 'u', thumbnail: 't', watched: false, progressSecs: 0, isLocked: true, releasedAt: null },
    ])
  })

  it('maps a null url (locked drip video) to an empty string', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: [{ id: 'vid-1', title: 'T', url: null, thumbnail: 't', watched: false, progressSecs: 0, isLocked: true }] }),
        { status: 200 },
      ),
    )

    const result = await fetchCourseSyllabus(COURSE_ID)

    expect(result).toEqual([
      { id: 'vid-1', title: 'T', url: '', thumbnail: 't', watched: false, progressSecs: 0, isLocked: true, releasedAt: null },
    ])
  })

  it('throws when the API returns a non-ok status', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 404 }))

    await expect(fetchCourseSyllabus(COURSE_ID)).rejects.toThrow('Course syllabus API responded with 404')
  })
})

describe('fetchCourseProgress', () => {
  const COURSE_ID = 'course-abc'
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue('test-jwt') } as never)
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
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

  it('returns watched and total counts from the course videos', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: MOCK_VIDEOS }), { status: 200 }),
    )

    const result = await fetchCourseProgress(COURSE_ID)

    // MOCK_VIDEOS: 1 watched, 2 total
    expect(result).toEqual({ watched: 1, total: 2 })
  })

  it('returns zero counts when the course has no videos', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [] }), { status: 200 }),
    )

    const result = await fetchCourseProgress(COURSE_ID)

    expect(result).toEqual({ watched: 0, total: 0 })
  })

  it('returns null when the videos fetch fails', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }))

    const result = await fetchCourseProgress(COURSE_ID)

    expect(result).toBeNull()
  })

  it('returns null when the user is not authenticated', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(auth).mockResolvedValue({ getToken: vi.fn().mockResolvedValue(null) } as never)

    const result = await fetchCourseProgress(COURSE_ID)

    expect(result).toBeNull()
  })
})

describe('fetchPublicCourseVideo', () => {
  const COURSE_ID = 'course-abc'
  const VIDEO_ID = 'vid-1'
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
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

  it('returns not_found when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(fetch).not.toHaveBeenCalled()
    expect(result).toEqual({ status: 'not_found' })
  })

  it('fetches from the public /courses/:id/videos/:videoId endpoint without an auth token', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: VIDEO_ID, title: 'Teaser', url: 'https://www.youtube.com/watch?v=vid-1', thumbnail: 'https://example.com/t.jpg' },
        }),
        { status: 200 },
      ),
    )

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(fetch).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe(`http://localhost:3011/courses/${COURSE_ID}/videos/${VIDEO_ID}`)
    const headers = calledInit.headers as Record<string, string>
    expect(headers['Authorization']).toBeUndefined()
    expect(headers['x-internal-api-key']).toBe('test-internal-secret')
    expect(headers['Accept']).toBe('application/json')
    expect(calledInit.cache).toBe('no-store')
    expect(result).toEqual({
      status: 'ok',
      video: {
        id: VIDEO_ID,
        title: 'Teaser',
        url: 'https://www.youtube.com/watch?v=vid-1',
        thumbnail: 'https://example.com/t.jpg',
        watched: false,
        progressSecs: 0,
        isLocked: false,
      },
    })
  })

  it('returns forbidden on a 403 response', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: 'Video is not available without a subscription' }), { status: 403 }),
    )

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(result).toEqual({ status: 'forbidden' })
  })

  it('returns not_found on a 404 response', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: 'Video not found' }), { status: 404 }),
    )

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(result).toEqual({ status: 'not_found' })
  })

  it('returns not_found on any other non-ok status', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 500 }))

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(result).toEqual({ status: 'not_found' })
  })

  it('accepts a top-level object response (mock style)', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: VIDEO_ID, title: 'Teaser', url: 'u', thumbnail: 't' }),
        { status: 200 },
      ),
    )

    const result = await fetchPublicCourseVideo(COURSE_ID, VIDEO_ID)

    expect(result.status).toBe('ok')
  })
})
