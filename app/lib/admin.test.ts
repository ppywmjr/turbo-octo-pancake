import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

import { auth } from '@clerk/nextjs/server'
import {
  fetchAdminProfile,
  isSuperAdmin,
  fetchAdminCourses,
  fetchAdminCourse,
  fetchAdminCourseVideos,
  fetchAdminDripEmailTemplates,
  fetchAdminVideos,
} from '@/app/lib/admin'

const BACKEND = 'http://localhost:3011'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stubFetch(handler: (url: string) => Response) {
  const fetchMock = vi.fn(async (url: string | URL | Request) => handler(String(url)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function signIn(token: string | null = 'test-jwt') {
  vi.mocked(auth).mockResolvedValue({
    getToken: vi.fn().mockResolvedValue(token),
  } as never)
}

describe('app/lib/admin', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET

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
    if (originalSecret === undefined) {
      delete process.env.INTERNAL_API_SECRET
    } else {
      process.env.INTERNAL_API_SECRET = originalSecret
    }
  })

  describe('fetchAdminProfile', () => {
    it('returns null when signed out', async () => {
      signIn(null)
      const fetchMock = stubFetch(() => jsonResponse(200, { data: {} }))

      expect(await fetchAdminProfile()).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('returns null when the backend URL is not configured', async () => {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
      const fetchMock = stubFetch(() => jsonResponse(200, { data: {} }))

      expect(await fetchAdminProfile()).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('returns the profile from the backend envelope', async () => {
      const profile = { id: 'u1', email: 'a@b.c', displayName: null, superAdmin: true }
      const fetchMock = stubFetch((url) => {
        expect(url).toBe(`${BACKEND}/me`)
        return jsonResponse(200, { success: true, data: profile })
      })

      expect(await fetchAdminProfile()).toEqual(profile)

      // The request carries the caller's bearer token, JSON accept header
      // and no-store caching.
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer test-jwt')
      expect(headers.Accept).toBe('application/json')
      expect(init.cache).toBe('no-store')
    })

    it('returns null for a non-ok response', async () => {
      stubFetch(() => jsonResponse(404, { success: false }))
      expect(await fetchAdminProfile()).toBeNull()
    })

    it('propagates a network failure (a backend outage is not "not an admin")', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
      await expect(fetchAdminProfile()).rejects.toThrow('network down')
    })
  })

  describe('isSuperAdmin', () => {
    it('is true for an admin profile', async () => {
      stubFetch(() => jsonResponse(200, { data: { superAdmin: true } }))
      expect(await isSuperAdmin()).toBe(true)
    })

    it('is false for a non-admin profile', async () => {
      stubFetch(() => jsonResponse(200, { data: { superAdmin: false } }))
      expect(await isSuperAdmin()).toBe(false)
    })

    it('is false when the profile cannot be fetched', async () => {
      stubFetch(() => jsonResponse(401, {}))
      expect(await isSuperAdmin()).toBe(false)
    })
  })

  describe('fetchAdminCourses', () => {
    it('returns the courses array', async () => {
      const fetchMock = stubFetch((url) => {
        expect(url).toContain('/admin/courses?limit=100')
        return jsonResponse(200, { success: true, data: [{ id: 'c1' }] })
      })

      expect(await fetchAdminCourses()).toEqual([{ id: 'c1' }])
      expect(fetchMock).toHaveBeenCalled()
    })

    it('returns null on a backend error', async () => {
      stubFetch(() => jsonResponse(500, {}))
      expect(await fetchAdminCourses()).toBeNull()
    })

    it('returns null when signed out', async () => {
      signIn(null)
      expect(await fetchAdminCourses()).toBeNull()
    })

    it('propagates a network failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
      await expect(fetchAdminCourses()).rejects.toThrow('network down')
    })
  })

  describe('fetchAdminCourse', () => {
    it('fetches one course by id', async () => {
      stubFetch((url) => {
        expect(url).toBe(`${BACKEND}/admin/courses/c1`)
        return jsonResponse(200, { success: true, data: { id: 'c1', title: 'T' } })
      })

      expect(await fetchAdminCourse('c1')).toMatchObject({ id: 'c1', title: 'T' })
    })

    it('returns null on a backend error', async () => {
      stubFetch(() => jsonResponse(404, {}))
      expect(await fetchAdminCourse('c1')).toBeNull()
    })
  })

  describe('fetchAdminCourseVideos', () => {
    it('returns the videos array', async () => {
      stubFetch((url) => {
        expect(url).toContain('/admin/courses/c1/videos?limit=100')
        return jsonResponse(200, { success: true, data: [{ id: 'v1', position: 1 }] })
      })

      expect(await fetchAdminCourseVideos('c1')).toEqual([{ id: 'v1', position: 1 }])
    })

    it('returns null on a backend error', async () => {
      stubFetch(() => jsonResponse(500, {}))
      expect(await fetchAdminCourseVideos('c1')).toBeNull()
    })
  })

  describe('fetchAdminDripEmailTemplates', () => {
    it('returns the template entries for the course', async () => {
      const templates = [
        { dayIndex: 0, resendTemplateId: 'tmpl_day1' },
        { dayIndex: 2, resendTemplateId: 'tmpl_day3' },
      ]
      stubFetch((url) => {
        expect(url).toBe(`${BACKEND}/admin/courses/c1/drip-templates`)
        return jsonResponse(200, { success: true, data: templates })
      })

      expect(await fetchAdminDripEmailTemplates('c1')).toEqual(templates)
    })

    it('returns null on a backend error', async () => {
      stubFetch(() => jsonResponse(404, {}))
      expect(await fetchAdminDripEmailTemplates('c1')).toBeNull()
    })

    it('returns null when signed out', async () => {
      signIn(null)
      expect(await fetchAdminDripEmailTemplates('c1')).toBeNull()
    })
  })

  describe('fetchAdminVideos', () => {
    it('sets search and detached query params', async () => {
      const fetchMock = stubFetch((url) => {
        expect(url).toContain('/admin/videos?')
        expect(url).toContain('search=hello')
        expect(url).toContain('detached=true')
        return jsonResponse(200, { success: true, data: [{ id: 'v1' }] })
      })

      const result = await fetchAdminVideos({ search: 'hello', detached: true })
      expect(result).toEqual([{ id: 'v1' }])

      const [url] = fetchMock.mock.calls[0] as unknown as [string]
      const parsed = new URL(String(url))
      // The page size is part of the contract with the admin pages.
      expect(parsed.searchParams.get('limit')).toBe('100')
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
      expect(init.cache).toBe('no-store')
    })

    it('omits search and detached when not given', async () => {
      const fetchMock = stubFetch((url) => {
        expect(url).not.toContain('search=')
        expect(url).not.toContain('detached=')
        return jsonResponse(200, { success: true, data: [] })
      })

      expect(await fetchAdminVideos({})).toEqual([])
      expect(fetchMock).toHaveBeenCalled()
    })

    it('returns null on a backend error', async () => {
      stubFetch(() => jsonResponse(500, {}))
      expect(await fetchAdminVideos({})).toBeNull()
    })

    it('returns null when signed out', async () => {
      signIn(null)
      expect(await fetchAdminVideos({})).toBeNull()
    })
  })
})