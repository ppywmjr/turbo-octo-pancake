import { auth } from '@clerk/nextjs/server'

import type { Video } from '@/app/types/video'
import type { CourseProgress } from '@/app/types/course'
import { serverFetch } from '@/app/lib/serverFetch'

export async function fetchCourseVideos(courseId: string): Promise<Video[]>
export async function fetchCourseVideos(courseId: string, videoId: string): Promise<Video | null>
export async function fetchCourseVideos(
  courseId: string,
  videoId?: string,
): Promise<Video[] | Video | null> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return videoId ? null : []

  const path = videoId
    ? `/me/courses/${courseId}/videos/${videoId}`
    : `/me/courses/${courseId}/videos`
  const url = new URL(path, baseUrl).toString()

  const { getToken } = await auth()
  const token = await getToken()
  if (!token) {
    throw new Error('User is not authenticated')
  }

  const res = await serverFetch(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Course videos API responded with ${res.status}`)
  }

  const json = await res.json()
  if (videoId) {
    return {
      id: json.data.id,
      title: json.data.title,
      url: json.data.url,
      thumbnail: json.data.thumbnail,
      watched: json.data.watched,
      progressSecs: json.data.progressSecs ?? 0,
    } satisfies Video
  }

  return json.data.map((item: Record<string, unknown>) => ({
    id: item.id as string,
    title: item.title as string,
    // Drip courses serve `url: null` for videos not yet released to the
    // viewer's cohort; locked cards never link to the player anyway.
    url: (item.url as string) ?? '',
    thumbnail: item.thumbnail as string,
    watched: item.watched as boolean,
    progressSecs: (item.progressSecs as number) ?? 0,
    // Carry the server-side lock flags through so the enrolled view can render
    // unreleased drip videos as locked cards with their unlock date. Absent on
    // older back ends → treat as unlocked (pre-drip behaviour).
    isLocked: item.isLocked === true,
    releasedAt: (item.releasedAt as string) ?? null,
  })) satisfies Video[]
}

/**
 * Result of the public single-video read (GET /courses/:id/videos/:videoId).
 * 'forbidden' means the video exists but requires a subscription; 'not_found'
 * covers unknown courses/videos and videos not part of the course.
 */
export type PublicCourseVideoResult =
  | { status: 'ok'; video: Video }
  | { status: 'forbidden' }
  | { status: 'not_found' }

/**
 * Fetch a single course video without authentication, for logged-out visitors
 * watching free-course or teaser videos. The upstream endpoint only serves
 * videos that are free to watch; progress fields are never included.
 */
export async function fetchPublicCourseVideo(
  courseId: string,
  videoId: string,
): Promise<PublicCourseVideoResult> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return { status: 'not_found' }

  const url = new URL(`/courses/${courseId}/videos/${videoId}`, baseUrl)

  const res = await serverFetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  if (res.status === 403) return { status: 'forbidden' }
  if (!res.ok) return { status: 'not_found' }

  const json = await res.json()
  const data = json.data ?? json
  return {
    status: 'ok',
    video: {
      id: data.id,
      title: data.title,
      url: data.url,
      thumbnail: data.thumbnail,
      watched: false,
      progressSecs: 0,
      isLocked: false,
    } satisfies Video,
  }
}

/**
 * Fetch a course's syllabus (video list) without authentication.
 *
 * Used by the course detail page to show locked video cards to users who are
 * not enrolled. The upstream endpoint is public — every video carries an
 * `isLocked` flag: free-course videos and a paid course's teaser video are
 * unlocked, everything else requires enrollment.
 */
export async function fetchCourseSyllabus(courseId: string): Promise<Video[]> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return []

  const url = new URL(`/courses/${courseId}/videos`, baseUrl).toString()

  const res = await serverFetch(url, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Course syllabus API responded with ${res.status}`)
  }

  const json = await res.json()
  const data = Array.isArray(json) ? json : (json.data ?? [])

  return data.map((item: Record<string, unknown>) => ({
    id: item.id as string,
    title: item.title as string,
    url: (item.url as string) ?? '',
    thumbnail: item.thumbnail as string,
    watched: item.watched as boolean,
    progressSecs: (item.progressSecs as number) ?? 0,
    // Conservative default: only an explicit `isLocked: false` unlocks a video,
    // so responses from older back ends (no flag) render as fully locked.
    isLocked: item.isLocked !== false,
    releasedAt: (item.releasedAt as string) ?? null,
  })) satisfies Video[]
}

/**
 * Fetch a course's watched/total lesson counts for progress display.
 * Returns null when the videos can't be fetched.
 */
export async function fetchCourseProgress(courseId: string): Promise<CourseProgress | null> {
  try {
    const videos = await fetchCourseVideos(courseId)
    return {
      watched: videos.filter((v) => v.watched).length,
      total: videos.length,
    }
  } catch {
    return null
  }
}
