import 'server-only'

import { auth } from '@clerk/nextjs/server'

import type {
  AdminCourse,
  AdminCourseVideo,
  AdminLibraryVideo,
  AdminProfile,
  DripEmailTemplateEntry,
} from '@/app/types/admin'
import { serverFetch } from '@/app/lib/serverFetch'

/**
 * Server-side data access for the admin area. Every call carries the
 * caller's Clerk session token (so the backend sees the real user) plus the
 * internal API key that serverFetch adds. The backend enforces super-admin
 * status on /admin/* itself — these helpers just surface 401/403 as null or
 * an error the caller decides how to render.
 */

function adminBaseUrl(): string | null {
  return process.env.SUBSCRIPTION_MANAGEMENT_URL ?? null
}

/** The caller's Clerk bearer headers, or null when signed out. */
async function adminAuthHeaders(): Promise<Record<string, string> | null> {
  const { getToken } = await auth()
  const token = await getToken()
  if (!token) return null
  return { Accept: 'application/json', Authorization: `Bearer ${token}` }
}

async function adminGet<T>(path: string): Promise<T | null> {
  const baseUrl = adminBaseUrl()
  const headers = await adminAuthHeaders()
  if (!baseUrl || !headers) return null

  // Network failures intentionally propagate: an admin-page fetch should
  // surface a backend outage, not masquerade as "not an admin" (which would
  // redirect to the generic unauthorized notice).
  const res = await serverFetch(new URL(path, baseUrl).toString(), {
    headers,
    cache: 'no-store',
  })
  if (!res.ok) return null

  const json = await res.json()
  // Real API returns { success: true, data: ... }; tolerate a bare payload.
  return (json.data ?? json) as T
}

/** The caller's profile — null when signed out, unknown, or not fetchable. */
export async function fetchAdminProfile(): Promise<AdminProfile | null> {
  return adminGet<AdminProfile>('/me')
}

/**
 * Whether the current user may see the admin area. UX gating only — the
 * backend /admin routes enforce the same flag independently.
 */
export async function isSuperAdmin(): Promise<boolean> {
  const profile = await fetchAdminProfile()
  return profile?.superAdmin ?? false
}

interface Pagination {
  total: number
  limit: number
  offset: number
  hasMore: boolean
}

async function adminGetPage<T>(path: string): Promise<{ data: T[]; pagination: Pagination } | null> {
  const baseUrl = adminBaseUrl()
  const headers = await adminAuthHeaders()
  if (!baseUrl || !headers) return null

  const res = await serverFetch(new URL(path, baseUrl).toString(), {
    headers,
    cache: 'no-store',
  })
  if (!res.ok) return null

  const json = await res.json()
  return {
    data: (Array.isArray(json) ? json : (json.data ?? [])) as T[],
    pagination: json.pagination as Pagination,
  }
}

/** All courses for the admin catalogue — published and drafts. */
export async function fetchAdminCourses(): Promise<AdminCourse[] | null> {
  const page = await adminGetPage<AdminCourse>('/admin/courses?limit=100')
  return page?.data ?? null
}

/** One course (draft or published) for the manager page. */
export async function fetchAdminCourse(courseId: string): Promise<AdminCourse | null> {
  return adminGet<AdminCourse>(`/admin/courses/${courseId}`)
}

/** The course's ordered videos for the manager page. */
export async function fetchAdminCourseVideos(
  courseId: string,
): Promise<AdminCourseVideo[] | null> {
  const page = await adminGetPage<AdminCourseVideo>(
    `/admin/courses/${courseId}/videos?limit=100`,
  )
  return page?.data ?? null
}

/** The course's configured per-day drip email templates. */
export async function fetchAdminDripEmailTemplates(
  courseId: string,
): Promise<DripEmailTemplateEntry[] | null> {
  return adminGet<DripEmailTemplateEntry[]>(
    `/admin/courses/${courseId}/drip-templates`,
  )
}

/**
 * Video library search. `detached` restricts to videos on no course.
 */
export async function fetchAdminVideos(options: {
  search?: string
  detached?: boolean
}): Promise<AdminLibraryVideo[] | null> {
  const params = new URLSearchParams({ limit: '100' })
  if (options.search) params.set('search', options.search)
  if (options.detached) params.set('detached', 'true')
  const page = await adminGetPage<AdminLibraryVideo>(`/admin/videos?${params.toString()}`)
  return page?.data ?? null
}